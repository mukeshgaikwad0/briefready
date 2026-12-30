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

    const [activityRes, profilesRes] = await Promise.all([
      supabase
        .from("activity_logs")
        .select("id, actor_user_id, entity_type, entity_id, action, diff_payload, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(80),
      supabase.from("profiles").select("id, full_name"),
    ]);
    if (activityRes.error) throw activityRes.error;

    const profileMap = new Map<string, string>();
    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, p.full_name || "Team Member");
    }

    const items = (activityRes.data ?? []).map((a: any) => ({
      ...a,
      actor_name: a.actor_user_id ? profileMap.get(a.actor_user_id) ?? "Team Member" : "System",
    }));

    return apiSuccess({ activity: items }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
