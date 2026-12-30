import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { RetentionPolicySchema } from "@/modules/projects/service";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/orgs/[orgId]/retention
 * Reads organization data retention policy (admin+).
 */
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

    const { data: org, error } = await supabase
      .from("organizations")
      .select("settings")
      .eq("id", ctx.organizationId)
      .single();
    if (error) throw error;

    const policy = RetentionPolicySchema.parse(org?.settings?.retention ?? {});
    return apiSuccess({ policy }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

/**
 * PATCH /api/orgs/[orgId]/retention
 * Updates organization data retention policy (admin+).
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const policy = RetentionPolicySchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: org } = await supabase
      .from("organizations")
      .select("settings")
      .eq("id", ctx.organizationId)
      .single();

    const nextSettings = { ...(org?.settings ?? {}), retention: policy };
    const { error } = await supabase
      .from("organizations")
      .update({ settings: nextSettings })
      .eq("id", ctx.organizationId);
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "organization",
      entityId: ctx.organizationId,
      action: "retention.policy_updated",
      diffPayload: policy,
    });

    return apiSuccess({ policy }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

/**
 * DELETE /api/orgs/[orgId]/retention
 * Owner-only purge of expired webhook events and archived requests older than retention policy.
 * Never logs confidential message bodies.
 */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgRole(orgId, "owner");
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: org } = await supabase
      .from("organizations")
      .select("settings")
      .eq("id", ctx.organizationId)
      .single();

    const policy = RetentionPolicySchema.parse(org?.settings?.retention ?? {});
    const reqCutoff = new Date(
      Date.now() - policy.requestRetentionDays * 24 * 60 * 60 * 1000
    ).toISOString();
    const hookCutoff = new Date(
      Date.now() - policy.webhookRetentionDays * 24 * 60 * 60 * 1000
    ).toISOString();

    const { count: archivedDeleted } = await supabase
      .from("requests")
      .delete({ count: "exact" })
      .eq("organization_id", ctx.organizationId)
      .eq("status", "archived")
      .lt("updated_at", reqCutoff);

    let webhooksDeleted = 0;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createSupabaseAdminClient() as any;
      const { count } = await admin
        .from("webhook_events")
        .delete({ count: "exact" })
        .eq("organization_id", ctx.organizationId)
        .lt("received_at", hookCutoff);
      webhooksDeleted = count ?? 0;
    }

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "organization",
      entityId: ctx.organizationId,
      action: "retention.purge_executed",
      diffPayload: {
        archivedRequestsDeleted: archivedDeleted ?? 0,
        webhookEventsDeleted: webhooksDeleted,
      },
    });

    return apiSuccess(
      {
        archivedRequestsDeleted: archivedDeleted ?? 0,
        webhookEventsDeleted: webhooksDeleted,
      },
      buildMeta(requestId, startedAt)
    );
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
