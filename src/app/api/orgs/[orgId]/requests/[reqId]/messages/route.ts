import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";
import { emitNotifications, getOrgLeadRecipientIds } from "@/modules/notifications/service";
import { appendOrgMessage } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const supabase = (await createSupabaseServerClient()) as any;
    const body = await request.json();

    const message = await appendOrgMessage(
      orgId,
      {
        requestId: reqId,
        direction: body.direction ?? "inbound",
        channel: body.channel ?? "manual",
        body: body.body,
        languageHint: body.languageHint,
      },
      supabase
    );

    if ((body.direction ?? "inbound") === "inbound") {
      const ctx = await requireOrgMember(orgId);
      const leads = await getOrgLeadRecipientIds(supabase, ctx.organizationId, ctx.userId);
      await emitNotifications(supabase, {
        organizationId: ctx.organizationId,
        recipientUserIds: leads,
        type: "reply_received",
        title: "New client reply recorded",
        body: "A follow-up inbound message was added to the request timeline.",
        linkPath: `/app/requests/${reqId}`,
      });
    }

    return apiSuccess({ message }, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
