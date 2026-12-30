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

    const { data, error } = await supabase
      .from("organization_members")
      .select("user_id, role, profiles(full_name, avatar_url)")
      .eq("organization_id", ctx.organizationId);
    if (error) throw error;

    const members = (data ?? []).map((m: any) => {
      const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      return {
        user_id: m.user_id,
        role: m.role,
        full_name: p?.full_name || "Team Member",
        avatar_url: p?.avatar_url ?? null,
      };
    });

    return apiSuccess({ members }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
