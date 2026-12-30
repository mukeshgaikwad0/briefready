import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; inviteId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, inviteId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const supabase = (await createSupabaseServerClient()) as any;

    const { error } = await supabase
      .from("invitations")
      .update({ status: "revoked" })
      .eq("id", inviteId)
      .eq("organization_id", ctx.organizationId)
      .eq("status", "pending");
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "invitation",
      entityId: inviteId,
      action: "team.invite_revoked",
      diffPayload: {},
    });

    return apiSuccess({ revoked: true }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
