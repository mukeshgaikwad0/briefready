import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { generateOpaqueToken } from "@/modules/integrations/crypto";
import { INVITE_EXPIRY_DAYS, InviteMemberSchema } from "@/modules/team/service";
import { writeActivityLog } from "@/modules/tenancy/service";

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
    const ctx = await requireOrgRole(orgId, "admin");
    const supabase = (await createSupabaseServerClient()) as any;

    // Never return token_hash in GET responses
    const { data, error } = await supabase
      .from("invitations")
      .select("id, email, role, status, expires_at, accepted_at, created_at")
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return apiSuccess({ invitations: data ?? [] }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const parsed = InviteMemberSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { rawToken, tokenHash } = generateOpaqueToken();
    const expiresAt = new Date(
      Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: invite, error } = await supabase
      .from("invitations")
      .insert({
        organization_id: ctx.organizationId,
        email: parsed.email,
        role: parsed.role,
        token_hash: tokenHash,
        status: "pending",
        invited_by: ctx.userId,
        expires_at: expiresAt,
      })
      .select("id, email, role, status, expires_at, created_at")
      .single();
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "invitation",
      entityId: invite.id,
      action: "team.invited",
      diffPayload: { email: parsed.email, role: parsed.role },
    });

    // Return raw invite URL ONCE at creation so admin can copy/share manually.
    // Only token_hash is persisted in PostgreSQL.
    return apiSuccess(
      {
        invitation: invite,
        invitePath: `/invite/${rawToken}`,
      },
      buildMeta(requestId, startedAt),
      201
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
