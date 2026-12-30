"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Briefcase,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { SourceHighlighter } from "@/components/SourceHighlighter";
import { FindingCard } from "@/components/FindingCard";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";
import {
  CHANNEL_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_STATUS_STYLES,
  RequestDetailPayload,
  WorkspaceMember,
} from "@/modules/workspace/types";
import type { RequestPriority, RequestStatus } from "@/lib/supabase/database.types";
import type { Finding } from "@/types/briefready";

const ALL_STATUSES: RequestStatus[] = [
  "new",
  "analyzing",
  "needs_review",
  "awaiting_client",
  "brief_ready",
  "conflict",
  "approved",
  "converted",
  "archived",
];

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const reqId = params?.id;
  const { activeOrg } = useWorkspace();
  const { notify } = useBriefReady();
  const [converting, setConverting] = useState(false);

  const [detail, setDetail] = useState<RequestDetailPayload | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [comments, setComments] = useState<
    Array<{ id: string; author_name: string; body: string; created_at: string }>
  >([]);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!activeOrg || !reqId) return;
    setLoading(true);
    setError(null);
    try {
      const [detRes, memRes, comRes] = await Promise.all([
        fetch(`/api/orgs/${activeOrg.id}/requests/${reqId}`),
        fetch(`/api/orgs/${activeOrg.id}/members`),
        fetch(`/api/orgs/${activeOrg.id}/requests/${reqId}/comments`),
      ]);
      const detJson = await detRes.json();
      const memJson = await memRes.json();
      const comJson = await comRes.json();
      if (!detRes.ok || !detJson.success || !detJson.data) {
        setError(detJson?.error?.message || "Request not found.");
        return;
      }
      setDetail(detJson.data);
      if (memJson.success) setMembers(memJson.data.members ?? []);
      if (comJson.success) setComments(comJson.data.comments ?? []);
    } catch {
      setError("Network error loading request detail.");
    } finally {
      setLoading(false);
    }
  }, [activeOrg, reqId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const canWrite = activeOrg && activeOrg.role !== "viewer";
  const canAssign =
    activeOrg && ["owner", "admin", "manager"].includes(activeOrg.role);

  const handleConvertToProject = async () => {
    if (!activeOrg || !reqId) return;
    setConverting(true);
    try {
      const res = await fetch(
        `/api/orgs/${activeOrg.id}/requests/${reqId}/convert`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lockInitialBrief: true }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        notify("error", "Conversion blocked", json?.error?.message);
        return;
      }
      notify("success", "Converted to project", "Approved Brief v1 preserved.");
      router.push(`/app/projects/${json.data.project.id}`);
    } finally {
      setConverting(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    if (!activeOrg || !reqId) return;
    setAnalyzing(true);
    try {
      const res = await fetch(
        `/api/orgs/${activeOrg.id}/requests/${reqId}/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ engineMode: "smart" }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        notify("error", "Analysis failed", json?.error?.message || "Error running engine.");
        return;
      }
      notify(
        "success",
        `Analysis v${json.data.version} complete`,
        `${json.data.findingsCount} evidence-checked findings via ${
          json.data.engineUsed === "gemini" ? "Gemini" : "rules-only fallback"
        }.`
      );
      await loadDetail();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleUpdateRequest = async (patch: {
    status?: RequestStatus;
    priority?: RequestPriority;
  }) => {
    if (!activeOrg || !reqId) return;
    const res = await fetch(`/api/orgs/${activeOrg.id}/requests/${reqId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      notify("error", "Update blocked", json?.error?.message || "Unable to update.");
      return;
    }
    notify("success", "Request updated");
    await loadDetail();
  };

  const handleAssign = async (assigneeUserId: string) => {
    if (!activeOrg || !reqId || !assigneeUserId) return;
    const res = await fetch(
      `/api/orgs/${activeOrg.id}/requests/${reqId}/assignments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assigneeUserId, isPrimary: true }),
      }
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      notify("error", "Assignment failed", json?.error?.message || "Requires manager+ role.");
      return;
    }
    notify("success", "Member assigned & notified");
    await loadDetail();
  };

  const handleAppendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !reqId || !newMessage.trim()) return;
    setSendingMsg(true);
    try {
      const res = await fetch(
        `/api/orgs/${activeOrg.id}/requests/${reqId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            direction: "inbound",
            channel: detail?.source_channel ?? "manual",
            body: newMessage.trim(),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        notify("error", "Could not add message", json?.error?.message);
        return;
      }
      setNewMessage("");
      notify("success", "Immutable reply recorded");
      await loadDetail();
    } finally {
      setSendingMsg(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !reqId || !newComment.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(
        `/api/orgs/${activeOrg.id}/requests/${reqId}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: newComment.trim() }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        notify("error", "Comment blocked", json?.error?.message);
        return;
      }
      setNewComment("");
      notify("success", "Internal comment added");
      await loadDetail();
    } finally {
      setPostingComment(false);
    }
  };

  const handleUpdateFinding = async (
    findingId: string,
    patch: Partial<Pick<Finding, "title" | "detail" | "category" | "status">>
  ) => {
    if (!activeOrg) return;
    const res = await fetch(`/api/orgs/${activeOrg.id}/findings/${findingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      notify("error", "Guardrail blocked update", json?.error?.message);
      return;
    }
    notify("success", "Finding saved to database");
    await loadDetail();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-sm text-slate-500 gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-royal" />
        Loading request detail...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="p-8">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error || "Request not found."}
        </div>
        <Link href="/app/inbox" className="mt-4 inline-block text-xs font-semibold text-royal">
          ← Back to Inbox
        </Link>
      </div>
    );
  }

  const primaryInbound =
    detail.messages.find((m) => m.direction === "inbound") ?? detail.messages[0];
  const findings = detail.latest_analysis?.findings ?? [];
  const currentAssignee = detail.assignments[0];

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/app/inbox"
            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-navy"
            aria-label="Back to inbox"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${REQUEST_STATUS_STYLES[detail.request.status]}`}
              >
                {REQUEST_STATUS_LABELS[detail.request.status]}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {detail.client?.name ?? "Unlinked Client"} ·{" "}
                {CHANNEL_LABELS[detail.source_channel]}
              </span>
            </div>
            <h1 className="mt-0.5 truncate text-lg font-bold text-navy">
              {detail.request.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAssign &&
            ["approved", "brief_ready"].includes(detail.request.status) && (
              <button
                type="button"
                disabled={converting}
                onClick={() => void handleConvertToProject()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                <Briefcase className="h-3.5 w-3.5" />
                {converting ? "Converting..." : "Convert to Project"}
              </button>
            )}
          {canWrite && (
            <button
              type="button"
              disabled={analyzing}
              onClick={handleRunAiAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-teal-400" />
              )}
              {detail.latest_analysis ? "Re-run AI Analysis" : "Run AI Analysis"}
            </button>
          )}
        </div>
      </div>

      {/* THREE-PANEL WORKSPACE LAYOUT */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* PANEL 1 (LEFT): Original Conversation & Immutable Highlights */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs xl:col-span-4 xl:h-[calc(100vh-140px)]">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-navy">Original Conversation</h2>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Lock className="h-3 w-3 text-teal-600" />
                Immutable client messages · exact offsets
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
              {detail.messages.length} msg{detail.messages.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="min-h-[300px] flex-1 overflow-hidden">
            {primaryInbound ? (
              <SourceHighlighter
                text={primaryInbound.body_immutable}
                sourceType="original"
                findings={findings}
                activeQuoteId={activeQuoteId}
                activeFindingId={activeFindingId}
                detectedLanguage={detail.request.detected_language}
                onSelectQuote={(qId, fId) => {
                  setActiveQuoteId(qId);
                  setActiveFindingId(fId);
                }}
              />
            ) : (
              <div className="p-6 text-xs text-slate-500">No messages recorded yet.</div>
            )}
          </div>

          {/* Follow-up replies + immutable append */}
          {detail.messages.length > 1 && (
            <div className="max-h-36 overflow-y-auto border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 space-y-2">
              {detail.messages.slice(1).map((m) => (
                <div key={m.id} className="rounded-lg bg-white p-2.5 text-xs ring-1 ring-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    {m.direction} · {new Date(m.received_at).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-slate-700 whitespace-pre-wrap">{m.body_immutable}</p>
                </div>
              ))}
            </div>
          )}

          {canWrite && (
            <form
              onSubmit={handleAppendMessage}
              className="flex items-center gap-2 border-t border-slate-200 p-3 bg-white"
            >
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Log follow-up client reply (immutable)..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-navy focus:border-royal focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingMsg || !newMessage.trim()}
                className="inline-flex items-center justify-center rounded-lg bg-royal p-2 text-white hover:bg-royal-600 disabled:opacity-50"
                aria-label="Record reply"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </section>

        {/* PANEL 2 (CENTER): AI Scope Intelligence (reuses FindingCard!) */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs xl:col-span-5 xl:h-[calc(100vh-140px)]">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-navy">AI Scope Intelligence</h2>
              <p className="text-[11px] text-slate-500">
                {detail.latest_analysis
                  ? `Version v${detail.latest_analysis.version_number} · ${
                      detail.latest_analysis.engine_used === "gemini"
                        ? "Gemini"
                        : "Rules-Only Fallback"
                    } · Manual review required`
                  : "Not yet analyzed — click Run AI Analysis"}
              </p>
            </div>
          </div>

          <div className="pane-scroll flex-1 overflow-y-auto p-4 space-y-3">
            {detail.latest_analysis && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  Verified quotes are necessary but do not prove interpretation. Review findings manually before approving briefs.
                </span>
              </div>
            )}

            {findings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-canvas/50 p-10 text-center">
                <Sparkles className="mx-auto h-7 w-7 text-royal" />
                <p className="mt-2 text-sm font-bold text-navy">Ready to extract scope</p>
                <p className="mt-1 text-xs text-slate-500">
                  Uses the exact same Gemini + deterministic quote verifier engine as the standalone MVP.
                </p>
              </div>
            ) : (
              findings.map((f) => (
                <FindingCard
                  key={f.id}
                  finding={f}
                  isActive={activeFindingId === f.id}
                  activeQuoteId={activeQuoteId}
                  onSelectQuote={(qId, fId) => {
                    setActiveQuoteId(qId);
                    setActiveFindingId(fId);
                  }}
                  onUpdate={(id, patch) => void handleUpdateFinding(id, patch)}
                  onDelete={() =>
                    notify("info", "Findings are version-preserved for audit history.")
                  }
                />
              ))
            )}
          </div>
        </section>

        {/* PANEL 3 (RIGHT): Metadata, Assignment & Activity Timeline */}
        <aside className="space-y-4 xl:col-span-3 xl:h-[calc(100vh-140px)] xl:overflow-y-auto pane-scroll pr-0.5">
          {/* Status & Priority */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Request Controls
            </h2>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Status
              </label>
              <select
                disabled={!canWrite}
                value={detail.request.status}
                onChange={(e) =>
                  void handleUpdateRequest({ status: e.target.value as RequestStatus })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-navy disabled:opacity-60"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {REQUEST_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Priority
              </label>
              <select
                disabled={!canWrite}
                value={detail.request.priority}
                onChange={(e) =>
                  void handleUpdateRequest({ priority: e.target.value as RequestPriority })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold capitalize text-navy disabled:opacity-60"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                Assigned Team Member
              </label>
              <select
                disabled={!canAssign}
                value={currentAssignee?.assignee_user_id ?? ""}
                onChange={(e) => void handleAssign(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-navy disabled:opacity-60"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name} ({m.role})
                  </option>
                ))}
              </select>
              {!canAssign && (
                <p className="mt-1 text-[10px] text-slate-400">
                  Assignment requires manager, admin, or owner role.
                </p>
              )}
            </div>
          </div>

          {/* Client Metadata */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Client & Source
            </h2>
            <p className="font-bold text-navy pt-1">
              {detail.client?.name ?? "Unlinked Client"}
            </p>
            {detail.client?.company && (
              <p className="text-slate-500">{detail.client.company}</p>
            )}
            {detail.client?.email && (
              <p className="text-slate-600">{detail.client.email}</p>
            )}
            <p className="pt-1 text-[11px] text-slate-400">
              Channel: {CHANNEL_LABELS[detail.source_channel]}
            </p>
            <p className="text-[11px] text-slate-400">
              Received: {new Date(detail.request.created_at).toLocaleString()}
            </p>
          </div>

          {/* Internal Comments (never visible to clients) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <MessageSquare className="h-3.5 w-3.5 text-royal" />
              Internal Comments ({comments.length})
            </h2>
            <p className="mt-0.5 text-[10px] text-slate-400">
              Team-only notes — never shared with clients.
            </p>
            <div className="mt-3 space-y-2 max-h-48 overflow-y-auto pane-scroll">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-400">No internal notes yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="rounded-lg bg-slate-50 p-2.5 text-xs ring-1 ring-slate-200/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-navy">{c.author_name}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(c.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))
              )}
            </div>
            {canWrite && (
              <form onSubmit={handlePostComment} className="mt-2.5 flex gap-1.5">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add internal note..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-royal focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={postingComment || !newComment.trim()}
                  className="rounded-lg bg-navy px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                >
                  Post
                </button>
              </form>
            )}
          </div>

          {/* Activity Timeline */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Activity className="h-3.5 w-3.5 text-teal-600" />
              Activity Timeline
            </h2>
            {detail.activity.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">No events logged yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5 border-l-2 border-slate-200 pl-3">
                {detail.activity.map((a) => (
                  <li key={a.id}>
                    <p className="text-[11px] font-semibold text-navy">
                      {a.actor_name}{" "}
                      <span className="font-mono text-royal">{a.action}</span>
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
