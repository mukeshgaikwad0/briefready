import { NextRequest } from "next/server";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { AuthorizationError } from "@/modules/auth/tenancy";
import { hashToken } from "@/modules/integrations/crypto";
import { emitNotifications, getOrgLeadRecipientIds } from "@/modules/notifications/service";
import { AcceptInviteSchema, isInvitationUsable } from "@/modules/team/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/invitations/accept
 * Verifies the hashed invitation token, checks expiry and authenticated user email,
 * inserts membership safely via server admin client, marks invite accepted, and notifies leads.
 */
export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      throw new AuthorizationError("UNAUTHENTICATED", "Sign in required to accept an invite.", 401);
    }

    const parsed = AcceptInviteSchema.parse(await request.json());
    const tokenHash = hashToken(parsed.token);

    const admin = createSupabaseAdminClient() as any;
    const { data: invite, error: iErr } = await admin
      .from("invitations")
      .select("id, organization_id, email, role, status, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (iErr) throw iErr;
    if (!invite) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Invitation token was not found.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    const usable = isInvitationUsable(invite);
    if (!usable.usable) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: usable.reason || "Invitation cannot be accepted.",
        status: 409,
        meta: buildMeta(requestId, startedAt),
      });
    }

    if (user.email && user.email.toLowerCase() !== invite.email.toLowerCase()) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: `This invite was sent to ${invite.email}. Please sign in with that email address.`,
        status: 403,
        meta: buildMeta(requestId, startedAt),
      });
    }

    await admin.from("organization_members").upsert(
      {
        organization_id: invite.organization_id,
        user_id: user.id,
        role: invite.role,
      },
      { onConflict: "organization_id,user_id" }
    );

    await admin
      .from("invitations")
      .update({ status: "accepted", accepted_at: new Date().toISOString() })
      .eq("id", invite.id);

    const leads = await getOrgLeadRecipientIds(admin, invite.organization_id, user.id);
    await emitNotifications(admin, {
      organizationId: invite.organization_id,
      recipientUserIds: leads,
      type: "member_joined",
      title: `${user.email ?? "A new member"} joined your workspace`,
      body: `Role assigned: ${invite.role}.`,
      linkPath: "/app/team",
    });

    await admin.from("activity_logs").insert({
      organization_id: invite.organization_id,
      actor_user_id: user.id,
      entity_type: "organization_member",
      entity_id: user.id,
      action: "team.invite_accepted",
      diff_payload: { role: invite.role },
    });

    return apiSuccess(
      { organizationId: invite.organization_id, role: invite.role },
      buildMeta(requestId, startedAt)
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
