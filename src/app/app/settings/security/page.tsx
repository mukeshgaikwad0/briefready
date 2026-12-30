"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";

export default function SecurityRetentionPage() {
  const { activeOrg } = useWorkspace();
  const { notify } = useBriefReady();
  const [requestDays, setRequestDays] = useState(365);
  const [webhookDays, setWebhookDays] = useState(30);
  const [autoPurge, setAutoPurge] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState(false);

  const isAdmin = activeOrg && ["owner", "admin"].includes(activeOrg.role);
  const isOwner = activeOrg?.role === "owner";

  useEffect(() => {
    if (!activeOrg || !isAdmin) {
      setLoading(false);
      return;
    }
    fetch(`/api/orgs/${activeOrg.id}/retention`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data?.policy) {
          setRequestDays(json.data.policy.requestRetentionDays);
          setWebhookDays(json.data.policy.webhookRetentionDays);
          setAutoPurge(Boolean(json.data.policy.autoPurgeArchived));
        }
      })
      .finally(() => setLoading(false));
  }, [activeOrg, isAdmin]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/retention`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestRetentionDays: Number(requestDays),
          webhookRetentionDays: Number(webhookDays),
          autoPurgeArchived: autoPurge,
        }),
      });
      if (res.ok) notify("success", "Retention policy saved");
    } finally {
      setSaving(false);
    }
  };

  const handlePurge = async () => {
    if (!activeOrg) return;
    setPurging(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/retention`, { method: "DELETE" });
      const json = await res.json();
      if (res.ok && json.success) {
        notify(
          "info",
          "Retention purge completed",
          `Removed ${json.data.archivedRequestsDeleted} archived request(s) and ${json.data.webhookEventsDeleted} webhook log(s).`
        );
      } else {
        notify("error", "Purge blocked", json?.error?.message);
      }
    } finally {
      setPurging(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Lock className="mx-auto h-8 w-8 text-slate-400" />
          <h1 className="mt-3 text-lg font-bold text-navy">Admin access required</h1>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-royal">
          Governance & Privacy
        </p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-navy sm:text-3xl">
          <ShieldCheck className="h-6 w-6 text-teal-600" />
          Data Retention & Deletion
        </h1>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-12 text-xs text-slate-500 gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-royal" />
          Loading retention policy...
        </div>
      ) : (
        <>
          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Archived Request Retention (days)
              </label>
              <input
                type="number"
                min={30}
                max={3650}
                value={requestDays}
                onChange={(e) => setRequestDays(Number(e.target.value))}
                className="mt-1 w-44 rounded-xl border border-slate-200 px-3 py-2 text-sm text-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Webhook Event Log Retention (days)
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={webhookDays}
                onChange={(e) => setWebhookDays(Number(e.target.value))}
                className="mt-1 w-44 rounded-xl border border-slate-200 px-3 py-2 text-sm text-navy"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={autoPurge}
                onChange={(e) => setAutoPurge(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-royal"
              />
              Flag expired archived records for scheduled purge
            </label>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-navy px-5 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Policy"}
            </button>
          </form>

          {isOwner && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6">
              <h2 className="text-sm font-bold text-rose-800">Owner Data Purge</h2>
              <p className="mt-1 text-xs text-rose-700">
                Permanently deletes archived requests older than {requestDays} days and webhook event
                logs older than {webhookDays} days. Raw confidential contents are never logged.
              </p>
              <button
                type="button"
                disabled={purging}
                onClick={handlePurge}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {purging ? "Purging..." : "Run Retention Purge Now"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
