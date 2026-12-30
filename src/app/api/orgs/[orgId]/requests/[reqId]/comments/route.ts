import { NextRequest } from "next/server";
import { apiSuccess, buildMeta, createRequestId } from "@/lib/api-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { handleWorkspaceError } from "@/lib/workspace-api";
import { requireOrgMember, requireOrgRole } from "@/modules/auth/tenancy";
import { emitNotifications } from "@/modules/notifications/service";
import { InternalCommentSchema } from "@/modules/team/service";
import { writeActivityLog } from "@/modules/tenancy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const ctx = await requireOrgMember(orgId);
    const supabase = (await createSupabaseServerClient()) as any;

    const [commentsRes, profilesRes] = await Promise.all([
      supabase
        .from("internal_comments")
        .select("id, author_user_id, body, mentioned_user_ids, created_at")
        .eq("organization_id", ctx.organizationId)
        .eq("request_id", reqId)
        .order("created_at", { ascending: true }),
      supabase.from("profiles").select("id, full_name"),
    ]);
    if (commentsRes.error) throw commentsRes.error;

    const profileMap = new Map<string, string>();
    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, p.full_name || "Team Member");
    }

    const comments = (commentsRes.data ?? []).map((c: any) => ({
      ...c,
      author_name: profileMap.get(c.author_user_id) ?? "Team Member",
    }));

    return apiSuccess({ comments }, buildMeta(requestId, startedAt));
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string; reqId: string }> }
) {
  const requestId = createRequestId();
  const startedAt = Date.now();
  try {
    const { orgId, reqId } = await context.params;
    const ctx = await requireOrgRole(orgId, "member");
    const parsed = InternalCommentSchema.parse(await request.json());
    const supabase = (await createSupabaseServerClient()) as any;

    const { data: comment, error } = await supabase
      .from("internal_comments")
      .insert({
        organization_id: ctx.organizationId,
        request_id: reqId,
        author_user_id: ctx.userId,
        body: parsed.body,
        mentioned_user_ids: parsed.mentionedUserIds,
      })
      .select("id, author_user_id, body, mentioned_user_ids, created_at")
      .single();
    if (error) throw error;

    // Notify mentioned teammates inside the same org
    if (parsed.mentionedUserIds.length > 0) {
      const { data: validMembers } = await supabase
        .from("organization_members")
        .select("user_id")
        .eq("organization_id", ctx.organizationId)
        .in("user_id", parsed.mentionedUserIds);

      const recipientIds = (validMembers ?? [])
        .map((m: { user_id: string }) => m.user_id)
        .filter((id: string) => id !== ctx.userId);

      await emitNotifications(supabase, {
        organizationId: ctx.organizationId,
        recipientUserIds: recipientIds,
        type: "comment_mention",
        title: "You were mentioned in an internal note",
        body: parsed.body.slice(0, 140),
        linkPath: `/app/requests/${reqId}`,
      });
    }

    await writeActivityLog(supabase, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "request",
      entityId: reqId,
      action: "comment.added",
      diffPayload: { commentId: comment.id },
    });

    return apiSuccess({ comment }, buildMeta(requestId, startedAt), 201);
  } catch (err) {
    return handleWorkspaceError(err, requestId, startedAt);
  }
}
