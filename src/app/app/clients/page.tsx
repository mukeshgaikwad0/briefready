"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Mail, Phone, Plus, Search, Users, X } from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";
import { CHANNEL_LABELS, WorkspaceClient } from "@/modules/workspace/types";

export default function ClientDirectoryPage() {
  const { activeOrg } = useWorkspace();
  const { notify } = useBriefReady();
  const [clients, setClients] = useState<WorkspaceClient[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"manual" | "portal" | "email" | "whatsapp">("email");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadClients = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/clients`);
      const json = await res.json();
      if (json.success) setClients(json.data.clients ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeOrg]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          company: company || undefined,
          email: email || undefined,
          phone_e164: phone || undefined,
          preferred_channel: channel,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErr(json?.error?.message || "Failed to add client.");
        return;
      }
      notify("success", "Client added to directory");
      setName("");
      setCompany("");
      setEmail("");
      setPhone("");
      setOpen(false);
      await loadClients();
    } finally {
      setSaving(false);
    }
  };

  const filtered = clients.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.name} ${c.company ?? ""} ${c.email ?? ""}`.toLowerCase().includes(q);
  });

  const canWrite = activeOrg && activeOrg.role !== "viewer";

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-royal">
            Directory
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy sm:text-3xl">
            Client Directory
          </h1>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <Plus className="h-4 w-4 text-teal-400" />
            Add Client
          </button>
        )}
      </div>

      <div className="relative mt-6 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search clients..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-navy focus:border-royal focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-16 text-xs text-slate-500 gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-royal" />
          Loading clients...
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-navy">No clients found</p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-navy">{c.name}</h2>
                  {c.company && <p className="text-xs text-slate-500">{c.company}</p>}
                </div>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                  {c.request_count ?? 0} req{(c.request_count ?? 0) === 1 ? "" : "s"}
                </span>
              </div>
              <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                {c.email && (
                  <p className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {c.email}
                  </p>
                )}
                {c.phone_e164 && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {c.phone_e164}
                  </p>
                )}
                <p className="pt-1 text-[11px] text-slate-400">
                  Preferred: {CHANNEL_LABELS[c.preferred_channel]}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy">Add Client</h2>
              <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Contact name *" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (E.164, e.g. +919876543210)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <select value={channel} onChange={(e) => setChannel(e.target.value as any)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
              <option value="email">Email</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="portal">Client Portal</option>
              <option value="manual">Manual</option>
            </select>
            {err && <p className="text-xs text-rose-600">{err}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white">
                {saving ? "Saving..." : "Save Client"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
