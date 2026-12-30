import "server-only";

export type NotificationEventType =
  | "request_new"
  | "reply_received"
  | "assigned"
  | "conflict_detected"
  | "brief_ready"
  | "comment_mention"
  | "member_joined";

export interface NotificationPayload {
  organizationId: string;
  recipientUserIds: string[];
  type: NotificationEventType;
  title: string;
  body?: string;
  linkPath?: string;
}

/**
 * Builds deduplicated notification rows for insertion into `public.notifications`.
 * Extracted as a pure helper so tests can verify fan-out across all 5+ event types.
 */
export function buildNotificationRows(payload: NotificationPayload) {
  const uniqueRecipients = [...new Set(payload.recipientUserIds.filter(Boolean))];
  return uniqueRecipients.map((userId) => ({
    organization_id: payload.organizationId,
    recipient_user_id: userId,
    type: payload.type,
    title: payload.title.slice(0, 160),
    body: payload.body ? payload.body.slice(0, 400) : null,
    link_path: payload.linkPath ?? null,
  }));
}

/**
 * Emits org-scoped workspace notifications (non-fatal if no recipients exist).
 */
export async function emitNotifications(
  supabase: any,
  payload: NotificationPayload
): Promise<{ sent: number }> {
  const rows = buildNotificationRows(payload);
  if (rows.length === 0) return { sent: 0 };

  const { error } = await supabase.from("notifications").insert(rows);
  if (error) throw error;
  return { sent: rows.length };
}

/**
 * Helper to fetch all active owner/admin/manager recipient IDs inside an org.
 */
export async function getOrgLeadRecipientIds(
  supabase: any,
  organizationId: string,
  excludeUserId?: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .in("role", ["owner", "admin", "manager"]);

  if (error || !data) return [];
  return data
    .map((r: { user_id: string }) => r.user_id)
    .filter((id: string) => id !== excludeUserId);
}
