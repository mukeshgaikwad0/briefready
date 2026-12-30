"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";

interface IntegrationItem {
  id: string;
  provider: "email_resend" | "email_postmark" | "whatsapp_meta";
  status: "active" | "paused" | "error";
  display_address: string;
  phone_number_id: string | null;
  token_hint: string | null;
  webhook_path: string;
  created_at: string;
}

export default function IntegrationsSettingsPage() {
  const { activeOrg } = useWorkspace();
  const { notify, copyToClipboard } = useBriefReady();
  const [items, setItems] = useState<IntegrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [provider, setProvider] = useState<"email_resend" | "email_postmark" | "whatsapp_meta">("email_resend");
  const [displayAddress, setDisplayAddress] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = activeOrg && ["owner", "admin"].includes(activeOrg.role);

  const load = useCallback(async () => {
    if (!activeOrg || !isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/integrations`);
      const json = await res.json();
      if (json.success) setItems(json.data.integrations ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeOrg, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/integrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          displayAddress,
          webhookSecret,
          verifyToken: verifyToken || undefined,
          accessToken: accessToken || undefined,
          phoneNumberId: phoneNumberId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || "Failed to save integration.");
        return;
      }
      notify("success", "Integration configured securely", "Credentials encrypted at rest (AES-256-GCM).");
      setDisplayAddress("");
      setWebhookSecret("");
      setVerifyToken("");
      setAccessToken("");
      setPhoneNumberId("");
      setOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string, status: "active" | "paused") => {
    if (!activeOrg) return;
    await fetch(`/api/orgs/${activeOrg.id}/integrations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    if (!activeOrg) return;
    await fetch(`/api/orgs/${activeOrg.id}/integrations/${id}`, { method: "DELETE" });
    notify("info", "Integration removed");
    await load();
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Lock className="mx-auto h-8 w-8 text-slate-400" />
          <h1 className="mt-3 text-lg font-bold text-navy">Admin access required</h1>
          <p className="mt-1 text-sm text-slate-600">
            Only organization owners and admins can configure inbound email and WhatsApp Business integrations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-royal">
            Optional Intake Channels
          </p>
          <h1 className="mt-1 text-2xl font-bold text-navy sm:text-3xl">
            Email & WhatsApp Integrations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Connect inbound email webhooks or the official WhatsApp Business Platform (Meta Cloud API).
            Secrets are encrypted server-side and never displayed again.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4 text-teal-400" />
          Connect Channel
        </button>
      </div>

      {/* Security reminder */}
      <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-xs text-teal-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
        <span>
          <strong>Official APIs only · Zero auto-send:</strong> WhatsApp uses only the official Meta Cloud API with verified{" "}
          <code className="rounded bg-white px-1 py-0.5 ring-1 ring-teal-200">X-Hub-Signature-256</code>{" "}
          webhooks and idempotent event deduplication. BriefReady never sends automated AI replies to clients.
        </span>
      </div>

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-xs text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-royal" />
            Loading integrations...
          </div>
        ) : items.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6">
              <Mail className="h-7 w-7 text-royal" />
              <h2 className="mt-3 text-sm font-bold text-navy">Inbound Email (Resend / Postmark)</h2>
              <p className="mt-1 text-xs text-slate-600">
                HMAC-verified webhooks, thread correlation via In-Reply-To headers, and strict attachment MIME allowlist.
              </p>
            </div>
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6">
              <MessageCircle className="h-7 w-7 text-teal-600" />
              <h2 className="mt-3 text-sm font-bold text-navy">WhatsApp Business Platform</h2>
              <p className="mt-1 text-xs text-slate-600">
                Official Meta Cloud API only — phone-to-client mapping, webhook challenge verification, and Hinglish message preservation.
              </p>
            </div>
          </div>
        ) : (
          items.map((item) => {
            const webhookUrl =
              typeof window !== "undefined"
                ? `${window.location.origin}${item.webhook_path}`
                : item.webhook_path;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {item.provider === "whatsapp_meta" ? (
                      <MessageCircle className="h-5 w-5 text-teal-600" />
                    ) : (
                      <Mail className="h-5 w-5 text-royal" />
                    )}
                    <div>
                      <p className="text-sm font-bold text-navy">{item.display_address}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.provider} {item.token_hint ? `· Key ${item.token_hint}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        item.status === "active"
                          ? "bg-teal-50 text-teal-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.status}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggle(item.id, item.status === "active" ? "paused" : "active")
                      }
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      title={item.status === "active" ? "Pause" : "Resume"}
                    >
                      {item.status === "active" ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete integration"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Webhook</span>
                  <code className="min-w-0 flex-1 truncate font-mono text-navy">{webhookUrl}</code>
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(webhookUrl, "Webhook URL copied");
                      setCopiedId(item.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-navy ring-1 ring-slate-200"
                  >
                    {copiedId === item.id ? <Check className="h-3 w-3 text-teal-600" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Integration Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy">Connect Intake Channel</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="email_resend">Email — Resend Inbound Webhook</option>
              <option value="email_postmark">Email — Postmark Inbound Webhook</option>
              <option value="whatsapp_meta">WhatsApp — Official Meta Cloud API</option>
            </select>

            <input
              type="text"
              required
              value={displayAddress}
              onChange={(e) => setDisplayAddress(e.target.value)}
              placeholder={
                provider === "whatsapp_meta"
                  ? "Display number (e.g., +91 98765 43210)"
                  : "Inbox address (e.g., briefs@agency.com)"
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />

            <input
              type="password"
              required
              minLength={8}
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder={
                provider === "whatsapp_meta"
                  ? "Meta App Secret (for X-Hub-Signature-256) *"
                  : "Webhook Signing Secret *"
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />

            {provider === "whatsapp_meta" && (
              <>
                <input
                  type="password"
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Webhook Verify Token (for GET hub.challenge)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="Meta Phone Number ID (optional)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Provider System User Access Token (encrypted)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </>
            )}

            {error && <p className="text-xs text-rose-600">{error}</p>}
            <p className="text-[11px] text-slate-500">
              All secrets are encrypted with AES-256-GCM before storage and are never sent back to the browser.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white"
              >
                {saving ? "Encrypting..." : "Save Channel"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
