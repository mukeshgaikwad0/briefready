"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  Shield,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";
import type { OrgRole } from "@/lib/supabase/database.types";
import type { WorkspaceMember } from "@/modules/workspace/types";

interface InvitationRow {
  id: string;
  email: string;
  role: string;
  status: string;
  expires_at: string;
  created_at: string;
}

const ASSIGNABLE_ROLES: OrgRole[] = ["admin", "manager", "member", "viewer"];

export default function TeamManagementPage() {
  const { activeOrg } = useWorkspace();
  const { notify, copyToClipboard } = useBriefReady();

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invites, setInvites] = useState<InvitationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "manager" | "member" | "viewer">("member");
  const [inviting, setInviting] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = activeOrg && ["owner", "admin"].includes(activeOrg.role);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const memRes = await fetch(`/api/orgs/${activeOrg.id}/members`);
      const memJson = await memRes.json();
      if (memJson.success) setMembers(memJson.data.members ?? []);

      if (["owner", "admin"].includes(activeOrg.role)) {
        const invRes = await fetch(`/api/orgs/${activeOrg.id}/invitations`);
        const invJson = await invRes.json();
        if (invJson.success) setInvites(invJson.data.invitations ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeOrg]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setError(null);
    setInviting(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || "Failed to create invitation.");
        return;
      }
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${json.data.invitePath}`
          : json.data.invitePath;
      setInviteLink(fullUrl);
      setEmail("");
      notify("success", "Invitation link created", "Copy and share manually with your teammate.");
      await load();
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberId: string, nextRole: OrgRole) => {
    if (!activeOrg) return;
    const res = await fetch(`/api/orgs/${activeOrg.id}/members/${memberId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      notify("error", "Role update blocked", json?.error?.message);
      return;
    }
    notify("success", "Member role updated");
    await load();
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!activeOrg) return;
    const res = await fetch(`/api/orgs/${activeOrg.id}/members/${memberId}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      notify("error", "Could not remove member", json?.error?.message);
      return;
    }
    notify("info", "Member removed");
    await load();
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!activeOrg) return;
    const res = await fetch(`/api/orgs/${activeOrg.id}/invitations/${inviteId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      notify("info", "Invitation revoked");
      await load();
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-royal">
            Access Control & RBAC
          </p>
          <h1 className="mt-1 text-2xl font-bold text-navy sm:text-3xl">
            Team Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Invite teammates with hashed expiring links and manage workspace role permissions.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setInviteLink(null);
              setError(null);
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <UserPlus className="h-4 w-4 text-teal-400" />
            Invite Member
          </button>
        )}
      </div>

      {/* Members Table */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-3 text-xs font-bold text-navy">
          <Shield className="h-4 w-4 text-royal" />
          Organization Members ({members.length})
        </div>
        {loading ? (
          <div className="flex items-center justify-center p-10 text-xs text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-royal" />
            Loading members...
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {members.map((m) => (
              <div
                key={m.user_id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div>
                  <p className="text-sm font-bold text-navy">{m.full_name}</p>
                  <p className="text-[11px] font-mono text-slate-400">
                    {m.user_id.slice(0, 8)}…
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin && (m.role !== "owner" || activeOrg?.role === "owner") ? (
                    <select
                      value={m.role}
                      onChange={(e) =>
                        void handleRoleChange(m.user_id, e.target.value as OrgRole)
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold capitalize text-navy"
                    >
                      {activeOrg?.role === "owner" && <option value="owner">owner</option>}
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                      {m.role}
                    </span>
                  )}

                  {isAdmin && m.role !== "owner" && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveMember(m.user_id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Remove member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pending Invitations (admin+) */}
      {isAdmin && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-3 text-xs font-bold text-navy">
            Invitations ({invites.length})
          </div>
          {invites.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">No invitations created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-navy">{inv.email}</p>
                    <p className="text-[11px] text-slate-500">
                      Role: <span className="capitalize font-medium">{inv.role}</span> · Expires{" "}
                      {new Date(inv.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize text-slate-700">
                      {inv.status}
                    </span>
                    {inv.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeInvite(inv.id)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Invite Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy">Invite Team Member</h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inviteLink ? (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-slate-600">
                  Share this one-time invitation link securely. Only its SHA-256 hash is stored in the database.
                </p>
                <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/50 p-2.5">
                  <input
                    readOnly
                    value={inviteLink}
                    className="min-w-0 flex-1 bg-transparent text-xs font-mono text-navy focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(inviteLink, "Invite link copied");
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-navy px-2.5 py-1.5 text-[11px] font-semibold text-white"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-teal-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Teammate Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teammate@agency.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="viewer">Viewer (read-only)</option>
                    <option value="member">Member (analyze & edit)</option>
                    <option value="manager">Manager (+ assign requests)</option>
                    <option value="admin">Admin (+ team & integrations)</option>
                  </select>
                </div>
                {error && <p className="text-xs text-rose-600">{error}</p>}
                <button
                  type="submit"
                  disabled={inviting}
                  className="w-full rounded-xl bg-navy py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {inviting ? "Creating..." : "Generate Secure Invite Link"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
