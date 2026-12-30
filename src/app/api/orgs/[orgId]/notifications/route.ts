import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember } from "@/modules/auth/tenancy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MarkReadSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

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
      .from("notifications")
      .select("id, organization_id, type, title, body, link_path, read_at, created_at")
      .eq("organization_id", ctx.organizationId)
      .eq("recipient_user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;

    const notifications = data ?? [];
    const unread_count = notifications.filter((n: any) => !n.read_at).length;

    return apiSuccess({ notifications, unread_count }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const parsed = MarkReadSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;
    const now = new Date().toISOString();

    let query = supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("organization_id", ctx.organizationId)
      .eq("recipient_user_id", ctx.userId);

    if (!parsed.markAll && parsed.notificationId) {
      query = query.eq("id", parsed.notificationId);
    }

    const { error } = await query;
    if (error) throw error;

    return apiSuccess({ updated: true }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
