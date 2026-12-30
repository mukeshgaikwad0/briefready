import { NextRequest } from "next/server";
import { apiError, apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole, type OrgRole } from "@/modules/auth/tenancy";
import { canManageMemberRole, UpdateMemberRoleSchema } from "@/modules/team/service";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; memberId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, memberId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const parsed = UpdateMemberRoleSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: target, error: tErr } = await supabase
      .from("organization_members")
      .select("id, user_id, role")
      .eq("organization_id", ctx.organizationId)
      .eq("user_id", memberId)
      .maybeSingle();
    if (tErr) throw tErr;
    if (!target) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Member not found in this organization.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    const { count: ownerCount } = await supabase
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ctx.organizationId)
      .eq("role", "owner")
      .neq("id", target.id);

    const check = canManageMemberRole({
      actorRole: ctx.role,
      targetCurrentRole: target.role as OrgRole,
      targetNewRole: parsed.role,
      remainingOwnersCount: ownerCount ?? 0,
    });
    if (!check.allowed) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: check.reason || "Role change not permitted.",
        status: 403,
        meta: buildMeta(requestId, startedAt),
      });
    }

    const { error: uErr } = await supabase
      .from("organization_members")
      .update({ role: parsed.role })
      .eq("id", target.id)
      .eq("organization_id", ctx.organizationId);
    if (uErr) throw uErr;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "organization_member",
      entityId: target.user_id,
      action: "team.role_updated",
      diffPayload: { from: target.role, to: parsed.role },
    });

    return apiSuccess({ updated: true, role: parsed.role }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; memberId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, memberId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: target } = await supabase
      .from("organization_members")
      .select("id, user_id, role")
      .eq("organization_id", ctx.organizationId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (!target) {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Member not found.",
        status: 404,
        meta: buildMeta(requestId, startedAt),
      });
    }

    if (target.role === "owner" && ctx.role !== "owner") {
      return apiError({
        code: "VALIDATION_ERROR",
        message: "Only an owner can remove another owner.",
        status: 403,
        meta: buildMeta(requestId, startedAt),
      });
    }

    const { error } = await supabase
      .from("organization_members")
      .delete()
      .eq("id", target.id)
      .eq("organization_id", ctx.organizationId);
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "organization_member",
      entityId: target.user_id,
      action: "team.member_removed",
      diffPayload: { previousRole: target.role },
    });

    return apiSuccess({ removed: true }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
