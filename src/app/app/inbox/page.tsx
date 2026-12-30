"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Inbox, Plus, Search } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  TableSkeleton,
} from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";
import {
  CHANNEL_LABELS,
  INBOX_FILTERS,
  InboxFilterKey,
  InboxRequestRow,
  PRIORITY_STYLES,
  REQUEST_STATUS_LABELS,
  REQUEST_STATUS_STYLES,
  WorkspaceClient,
} from "@/modules/workspace/types";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export default function UnifiedInboxPage() {
  const { activeOrg } = useWorkspace();
  const { notify } = useBriefReady();

  const [filter, setFilter] = useState<InboxFilterKey>("all");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<InboxRequestRow[]>([]);
  const [clients, setClients] = useState<WorkspaceClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [channel, setChannel] = useState<"manual" | "portal" | "email" | "whatsapp">("manual");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [messageBody, setMessageBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ filter });
      if (search.trim()) params.set("q", search.trim());
      const [reqRes, cliRes] = await Promise.all([
        fetch(`/api/orgs/${activeOrg.id}/requests?${params.toString()}`),
        fetch(`/api/orgs/${activeOrg.id}/clients`),
      ]);
      const reqJson = await reqRes.json();
      const cliJson = await cliRes.json();
      if (reqJson.success) setRows(reqJson.data.requests ?? []);
      if (cliJson.success) setClients(cliJson.data.clients ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeOrg, filter, search]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setFormErr(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          clientId: clientId || undefined,
          channel,
          priority,
          initialMessageBody: messageBody,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormErr(json?.error?.message || "Failed to create request.");
        return;
      }
      notify("success", "Request added to inbox");
      setTitle("");
      setClientId("");
      setMessageBody("");
      setModalOpen(false);
      await loadInbox();
    } finally {
      setSubmitting(false);
    }
  };

  const canWrite = activeOrg && activeOrg.role !== "viewer";

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-5">
      <PageHeader
        eyebrow="Agency Inbox"
        title="Unified Requests Inbox"
        description="Triage every incoming brief across manual paste, public portal, email, and official WhatsApp."
        actions={
          canWrite ? (
            <Button
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5 text-teal-400" />}
              onClick={() => setModalOpen(true)}
            >
              New Request
            </Button>
          ) : undefined
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1">
          {INBOX_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition ${
                filter === f.key
                  ? "bg-navy text-white shadow-[0_1px_2px_rgba(11,23,48,0.16)]"
                  : "text-slate-600 hover:bg-slate-100 hover:text-navy"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, title, assignee, channel..."
            className="w-full rounded-lg border border-slate-200 bg-canvas/50 py-2 pl-9 pr-3 text-xs text-navy placeholder:text-slate-400 focus:border-royal focus:bg-white focus:ring-2 focus:ring-royal/15"
          />
        </div>
      </Card>

      {/* Data Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title={`No requests in "${INBOX_FILTERS.find((x) => x.key === filter)?.label}"`}
              description="Try another filter tab or add a new client request directly."
              action={
                canWrite ? (
                  <Button size="sm" onClick={() => setModalOpen(true)}>
                    New Request
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="sticky top-0 bg-surface-muted/90 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Client</th>
                  <th scope="col" className="px-4 py-3">Request Title</th>
                  <th scope="col" className="px-4 py-3">Source Channel</th>
                  <th scope="col" className="px-4 py-3">Received</th>
                  <th scope="col" className="px-4 py-3">Assignee</th>
                  <th scope="col" className="px-4 py-3">Priority</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="transition hover:bg-blue-50/35">
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-700">
                      {r.client_name}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/app/requests/${r.id}`}
                        className="font-semibold text-navy transition hover:text-royal"
                      >
                        {r.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                      {CHANNEL_LABELS[r.source_channel]}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-500 tabular-nums">
                      {new Date(r.created_at).toLocaleDateString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {r.assignee_name ? (
                        <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-navy">
                            {initials(r.assignee_name)}
                          </span>
                          {r.assignee_name}
                        </span>
                      ) : (
                        <span className="italic text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_STYLES[r.priority]}`}
                      >
                        {r.priority}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${REQUEST_STATUS_STYLES[r.status]}`}
                      >
                        {REQUEST_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Client Request"
        subtitle="Original client message is stored immutably with a SHA-256 hash."
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Request Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., E-commerce Checkout Redesign"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-navy focus:border-royal focus:ring-2 focus:ring-royal/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-navy"
            >
              <option value="">No client linked</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as any)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-navy"
            >
              <option value="manual">Manual Paste</option>
              <option value="email">Email</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="portal">Client Portal</option>
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-navy"
            >
              <option value="low">Low Priority</option>
              <option value="normal">Normal</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Original Client Message *
            </label>
            <textarea
              required
              minLength={10}
              rows={6}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder="Paste the exact client message (immutable once saved)..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm leading-relaxed text-navy focus:border-royal focus:ring-2 focus:ring-royal/15"
            />
          </div>

          {formErr && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">
              {formErr}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={submitting}>
              Save Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
