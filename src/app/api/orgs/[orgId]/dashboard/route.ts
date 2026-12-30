import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError, loadInboxRowsForOrg } from "@/lib/workspace-api";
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

    const [rows, clientsCountRes, activityRes, profilesRes] = await Promise.all([
      loadInboxRowsForOrg(supabase, ctx.organizationId),
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", ctx.organizationId),
      supabase
        .from("activity_logs")
        .select("id, actor_user_id, entity_type, entity_id, action, diff_payload, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase.from("profiles").select("id, full_name"),
    ]);

    const profileMap = new Map<string, string>();
    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, p.full_name || "Team Member");
    }

    const counts = {
      total: rows.length,
      new: rows.filter((r: any) => r.status === "new").length,
      unassigned: rows.filter((r: any) => r.assignee_user_id === null).length,
      assigned_to_me: rows.filter((r: any) => r.assignee_user_id === ctx.userId).length,
      needs_review: rows.filter((r: any) =>
        ["needs_review", "analyzing", "conflict"].includes(r.status)
      ).length,
      awaiting_client: rows.filter((r: any) => r.status === "awaiting_client").length,
      brief_ready: rows.filter((r: any) => r.status === "brief_ready").length,
      approved: rows.filter((r: any) =>
        ["approved", "converted"].includes(r.status)
      ).length,
      archived: rows.filter((r: any) => r.status === "archived").length,
      clients: clientsCountRes.count ?? 0,
    };

    const recent_activity = (activityRes.data ?? []).map((a: any) => ({
      ...a,
      actor_name: a.actor_user_id ? profileMap.get(a.actor_user_id) ?? "Team Member" : "System",
    }));

    return apiSuccess(
      { counts, recent_requests: rows.slice(0, 8), recent_activity },
      buildMeta(requestId, startedAt)
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
