import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgRole } from "@/modules/auth/tenancy";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateStatusSchema = z.object({
  status: z.enum(["active", "paused"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; integrationId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, integrationId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const parsed = UpdateStatusSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { error } = await supabase
      .from("integrations")
      .update({ status: parsed.status })
      .eq("id", integrationId)
      .eq("organization_id", ctx.organizationId);
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "integration",
      entityId: integrationId,
      action: `integration.status.${parsed.status}`,
      diffPayload: {},
    });

    return apiSuccess({ updated: true, status: parsed.status }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; integrationId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, integrationId } = await context.params;
    const ctx = await requireOrgRole(orgId, "admin");
    const supabase = (await createSupabaseServerClient()) as any;

    const { error } = await supabase
      .from("integrations")
      .delete()
      .eq("id", integrationId)
      .eq("organization_id", ctx.organizationId);
    if (error) throw error;

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "integration",
      entityId: integrationId,
      action: "integration.deleted",
      diffPayload: {},
    });

    return apiSuccess({ deleted: true }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
