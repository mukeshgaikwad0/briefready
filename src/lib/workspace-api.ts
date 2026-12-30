import "server-only";
import { ZodError } from "zod";
import { apiError, buildMeta } from "@/lib/api-response";
import { AuthorizationError } from "@/modules/auth/tenancy";

export function handleWorkspaceError(
  err: unknown,
  requestId: string,
  startedAt: number
) {
  if (err instanceof AuthorizationError) {
    return apiError({
      code: err.status === 401 ? "CONSENT_REQUIRED" : "VALIDATION_ERROR",
      message: err.message,
      status: err.status,
      meta: buildMeta(requestId, startedAt),
    });
  }

  if (err instanceof ZodError) {
    return apiError({
      code: "VALIDATION_ERROR",
      message: "Invalid request data.",
      status: 400,
      details: err.issues.map((i) => ({
        field: i.path.join(".") || "body",
        message: i.message,
      })),
      meta: buildMeta(requestId, startedAt),
    });
  }

  const message =
    err instanceof Error ? err.message : "Unexpected database error.";
  return apiError({
    code: "INTERNAL_ERROR",
    message,
    status: 500,
    meta: buildMeta(requestId, startedAt),
  });
}

export async function loadInboxRowsForOrg(
  supabase: any,
  organizationId: string
) {
  const { data: requests, error: rErr } = await supabase
    .from("requests")
    .select(
      "id, title, status, priority, detected_language, client_id, created_at, updated_at"
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  if (rErr) throw rErr;

  const [clientsRes, assignmentsRes, messagesRes, profilesRes] =
    await Promise.all([
      supabase
        .from("clients")
        .select("id, name")
        .eq("organization_id", organizationId),
      supabase
        .from("request_assignments")
        .select("request_id, assignee_user_id, is_primary, assigned_at")
        .eq("organization_id", organizationId)
        .order("assigned_at", { ascending: false }),
      supabase
        .from("messages")
        .select("request_id, channel, received_at")
        .eq("organization_id", organizationId)
        .eq("direction", "inbound")
        .order("received_at", { ascending: true }),
      supabase.from("profiles").select("id, full_name"),
    ]);

  const clientMap = new Map<string, string>();
  for (const c of clientsRes.data ?? []) clientMap.set(c.id, c.name);

  const profileMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    profileMap.set(p.id, p.full_name || "Team Member");
  }

  const channelMap = new Map<string, string>();
  for (const m of messagesRes.data ?? []) {
    if (!channelMap.has(m.request_id)) channelMap.set(m.request_id, m.channel);
  }

  const assignmentMap = new Map<string, { userId: string; name: string }>();
  for (const a of assignmentsRes.data ?? []) {
    const existing = assignmentMap.get(a.request_id);
    if (!existing || a.is_primary) {
      assignmentMap.set(a.request_id, {
        userId: a.assignee_user_id,
        name: profileMap.get(a.assignee_user_id) || "Team Member",
      });
    }
  }

  return (requests ?? []).map((r: any) => {
    const assignee = assignmentMap.get(r.id);
    return {
      id: r.id as string,
      title: r.title as string,
      status: r.status,
      priority: r.priority,
      detected_language: r.detected_language,
      source_channel: (channelMap.get(r.id) ?? "manual") as
        | "manual"
        | "portal"
        | "email"
        | "whatsapp",
      client_id: (r.client_id as string | null) ?? null,
      client_name: r.client_id
        ? clientMap.get(r.client_id) ?? "Unknown Client"
        : "Unlinked Client",
      assignee_user_id: assignee?.userId ?? null,
      assignee_name: assignee?.name ?? null,
      created_at: r.created_at as string,
      updated_at: r.updated_at as string,
    };
  });
}
