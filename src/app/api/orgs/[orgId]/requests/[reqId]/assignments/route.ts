import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { assignOrgRequest } from "@/modules/tenancy/service";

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

    const assignment = await assignOrgRequest(
      orgId,
      {
        requestId: reqId,
        assigneeUserId: body.assigneeUserId,
        isPrimary: body.isPrimary ?? true,
      },
      supabase
    );

    // Notify assigned member
    await supabase.from("notifications").insert({
      organization_id: orgId,
      recipient_user_id: assignment.assignee_user_id,
      type: "assigned",
      title: "Request assigned to you",
      body: "A client request has been assigned to you for scope review.",
      link_path: `/app/requests/${reqId}`,
    });

    return apiSuccess({ assignment }, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
