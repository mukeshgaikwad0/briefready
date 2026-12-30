import type { Finding } from "@/types/briefready";
import type {
  MessageChannel,
  OrgRole,
  RequestPriority,
  RequestStatus,
} from "@/lib/supabase/database.types";

export type InboxFilterKey =
  | "all"
  | "new"
  | "unassigned"
  | "assigned_to_me"
  | "needs_review"
  | "awaiting_client"
  | "brief_ready"
  | "approved"
  | "archived";

export const INBOX_FILTERS: Array<{ key: InboxFilterKey; label: string }> = [
  { key: "all", label: "All Requests" },
  { key: "new", label: "New" },
  { key: "unassigned", label: "Unassigned" },
  { key: "assigned_to_me", label: "Assigned to Me" },
  { key: "needs_review", label: "Under Review" },
  { key: "awaiting_client", label: "Waiting for Client" },
  { key: "brief_ready", label: "Brief Ready" },
  { key: "approved", label: "Approved" },
  { key: "archived", label: "Archived" },
];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  new: "New",
  analyzing: "Analyzing",
  needs_review: "Under Review",
  awaiting_client: "Waiting for Client",
  brief_ready: "Brief Ready",
  conflict: "Conflict",
  approved: "Approved",
  converted: "Converted",
  archived: "Archived",
};

export const REQUEST_STATUS_STYLES: Record<RequestStatus, string> = {
  new: "bg-blue-50 text-royal ring-blue-200",
  analyzing: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  needs_review: "bg-amber-50 text-amber-800 ring-amber-200",
  awaiting_client: "bg-violet-50 text-violet-700 ring-violet-200",
  brief_ready: "bg-teal-50 text-teal-700 ring-teal-200",
  conflict: "bg-rose-50 text-rose-700 ring-rose-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  converted: "bg-navy/10 text-navy ring-navy/20",
  archived: "bg-slate-100 text-slate-600 ring-slate-200",
};

export const PRIORITY_STYLES: Record<RequestPriority, string> = {
  low: "bg-slate-100 text-slate-600",
  normal: "bg-blue-50 text-royal",
  high: "bg-amber-50 text-amber-800",
  urgent: "bg-rose-50 text-rose-700",
};

export const CHANNEL_LABELS: Record<MessageChannel, string> = {
  manual: "Manual Paste",
  portal: "Client Portal",
  email: "Email",
  whatsapp: "WhatsApp",
};

export interface WorkspaceOrg {
  id: string;
  name: string;
  slug: string;
  plan_tier: string;
  role: OrgRole;
}

export interface WorkspaceMember {
  user_id: string;
  role: OrgRole;
  full_name: string;
  avatar_url: string | null;
}

export interface WorkspaceClient {
  id: string;
  organization_id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone_e164: string | null;
  preferred_channel: MessageChannel;
  notes: string | null;
  request_count?: number;
  created_at: string;
}

export interface InboxRequestRow {
  id: string;
  title: string;
  status: RequestStatus;
  priority: RequestPriority;
  detected_language: "en" | "hinglish";
  source_channel: MessageChannel;
  client_id: string | null;
  client_name: string;
  assignee_user_id: string | null;
  assignee_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMessage {
  id: string;
  direction: "inbound" | "outbound_manual" | "system";
  channel: MessageChannel;
  body_immutable: string;
  body_hash_sha256: string;
  language_hint: string | null;
  received_at: string;
}

export interface WorkspaceActivityItem {
  id: string;
  actor_user_id: string | null;
  actor_name: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  diff_payload: Record<string, unknown>;
  created_at: string;
}

export interface WorkspaceNotification {
  id: string;
  organization_id: string;
  type: string;
  title: string;
  body: string | null;
  link_path: string | null;
  read_at: string | null;
  created_at: string;
}

export interface RequestDetailPayload {
  request: {
    id: string;
    organization_id: string;
    title: string;
    status: RequestStatus;
    priority: RequestPriority;
    detected_language: "en" | "hinglish";
    client_id: string | null;
    latest_analysis_id: string | null;
    created_at: string;
    updated_at: string;
  };
  client: WorkspaceClient | null;
  source_channel: MessageChannel;
  messages: WorkspaceMessage[];
  assignments: Array<{
    id: string;
    assignee_user_id: string;
    assignee_name: string;
    is_primary: boolean;
    assigned_at: string;
  }>;
  latest_analysis: {
    id: string;
    version_number: number;
    engine_used: "gemini" | "rules_only";
    model_name: string | null;
    fallback_used: boolean;
    requires_manual_review: boolean;
    created_at: string;
    findings: Finding[];
  } | null;
  activity: WorkspaceActivityItem[];
}

export interface DashboardSummary {
  counts: {
    total: number;
    new: number;
    unassigned: number;
    assigned_to_me: number;
    needs_review: number;
    awaiting_client: number;
    brief_ready: number;
    approved: number;
    archived: number;
    clients: number;
  };
  recent_requests: InboxRequestRow[];
  recent_activity: WorkspaceActivityItem[];
}

/**
 * Pure filter helper reused by both the API route and Vitest RBAC/filter tests.
 */
export function filterInboxRequests(
  rows: InboxRequestRow[],
  filter: InboxFilterKey,
  currentUserId: string,
  search?: string
): InboxRequestRow[] {
  const q = search?.trim().toLowerCase() ?? "";
  return rows.filter((row) => {
    switch (filter) {
      case "new":
        if (row.status !== "new") return false;
        break;
      case "unassigned":
        if (row.assignee_user_id !== null) return false;
        break;
      case "assigned_to_me":
        if (row.assignee_user_id !== currentUserId) return false;
        break;
      case "needs_review":
        if (row.status !== "needs_review" && row.status !== "analyzing" && row.status !== "conflict") {
          return false;
        }
        break;
      case "awaiting_client":
        if (row.status !== "awaiting_client") return false;
        break;
      case "brief_ready":
        if (row.status !== "brief_ready") return false;
        break;
      case "approved":
        if (row.status !== "approved" && row.status !== "converted") return false;
        break;
      case "archived":
        if (row.status !== "archived") return false;
        break;
      case "all":
      default:
        break;
    }

    if (q) {
      const hay = `${row.title} ${row.client_name} ${row.source_channel} ${row.assignee_name ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function isSupabasePublicConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );
}
