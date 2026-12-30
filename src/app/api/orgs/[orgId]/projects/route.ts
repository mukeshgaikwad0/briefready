import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";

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

    const [projectsRes, clientsRes, briefsRes] = await Promise.all([
      supabase
        .from("projects")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false }),
      supabase
        .from("clients")
        .select("id, name")
        .eq("organization_id", ctx.organizationId),
      supabase
        .from("project_briefs")
        .select("project_id, version_number")
        .eq("organization_id", ctx.organizationId),
    ]);
    if (projectsRes.error) throw projectsRes.error;

    const clientMap = new Map<string, string>();
    for (const c of clientsRes.data ?? []) clientMap.set(c.id, c.name);

    const versionCountMap = new Map<string, number>();
    for (const b of briefsRes.data ?? []) {
      versionCountMap.set(
        b.project_id,
        Math.max(versionCountMap.get(b.project_id) ?? 0, b.version_number)
      );
    }

    const projects = (projectsRes.data ?? []).map((p: any) => ({
      ...p,
      client_name: p.client_id ? clientMap.get(p.client_id) ?? "Client" : "Unlinked",
      latest_brief_version: versionCountMap.get(p.id) ?? 0,
    }));

    return apiSuccess({ projects }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
