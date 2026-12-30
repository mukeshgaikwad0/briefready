import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError, loadInboxRowsForOrg } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";
import { computeAgencyAnalytics } from "@/modules/projects/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const supabase = (await createSupabaseServerClient()) as any;

    const [inboxRows, projectsRes, analysesCountRes, conflictsRes] =
      await Promise.all([
        loadInboxRowsForOrg(supabase, ctx.organizationId),
        supabase
          .from("projects")
          .select("status, approved_budget")
          .eq("organization_id", ctx.organizationId),
        supabase
          .from("analyses")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", ctx.organizationId),
        supabase
          .from("conflicts")
          .select("resolution")
          .eq("organization_id", ctx.organizationId),
      ]);

    const conflicts = conflictsRes.data ?? [];
    const analytics = computeAgencyAnalytics({
      requests: inboxRows.map((r: any) => ({
        status: r.status,
        detected_language: r.detected_language,
        channel: r.source_channel,
        created_at: r.created_at,
      })),
      projects: projectsRes.data ?? [],
      analysesCount: analysesCountRes.count ?? 0,
      conflictsCount: conflicts.length,
      unresolvedConflictsCount: conflicts.filter(
        (c: any) => c.resolution === "unresolved"
      ).length,
    });

    return apiSuccess(analytics, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
