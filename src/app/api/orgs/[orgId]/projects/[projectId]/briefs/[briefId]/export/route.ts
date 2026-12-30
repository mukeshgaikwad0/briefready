import { NextRequest, NextResponse } from "next/server";
import { apiError, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/orgs/[orgId]/projects/[projectId]/briefs/[briefId]/export?format=markdown|json
 * Supports both clean Markdown (.md) and structured JSON exports with no-store caching.
 */
export async function GET(
  request: NextRequest,
  context: {
    params: Promise<{ orgId: string; projectId: string; briefId: string }>;
  }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, projectId, briefId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const format = request.nextUrl.searchParams.get("format") === "json" ? "json" : "markdown";
    const supabase = (await createSupabaseServerClient()) as any;

    const [projRes, briefRes] = await Promise.all([
      supabase
        .from("projects")
        .select("id, name, status, approved_budget, currency, target_launch_date")
        .eq("id", projectId)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
      supabase
        .from("project_briefs")
        .select("*")
        .eq("id", briefId)
        .eq("project_id", projectId)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
    ]);

    if (!projRes.data || !briefRes.data) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Project brief version not found.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    const safeSlug = String(projRes.data.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const filename = `${safeSlug || "project"}-brief-v${briefRes.data.version_number}`;

    if (format === "json") {
      const jsonExport = {
        exportedAt: new Date().toISOString(),
        project: projRes.data,
        brief: {
          id: briefRes.data.id,
          version: briefRes.data.version_number,
          title: briefRes.data.title,
          isLocked: briefRes.data.is_locked,
          sections: briefRes.data.sections_json,
          checklist: briefRes.data.checklist_json,
          createdAt: briefRes.data.created_at,
        },
      };
      return new NextResponse(JSON.stringify(jsonExport, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}.json"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return new NextResponse(String(briefRes.data.markdown_snapshot || ""), {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.md"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
