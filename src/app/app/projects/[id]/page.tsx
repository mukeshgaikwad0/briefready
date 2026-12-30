"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Download,
  FileJson,
  GitCompareArrows,
  Loader2,
  Lock,
} from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useBriefReady } from "@/context/BriefReadyContext";

interface BriefVersion {
  id: string;
  version_number: number;
  title: string;
  is_locked: boolean;
  sections_json: Array<{ key: string; title: string; content: string; isTbc?: boolean }>;
  markdown_snapshot: string;
  created_at: string;
}

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id;
  const { activeOrg } = useWorkspace();
  const { notify } = useBriefReady();

  const [project, setProject] = useState<any>(null);
  const [briefs, setBriefs] = useState<BriefVersion[]>([]);
  const [scopeChanges, setScopeChanges] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [selectedBriefId, setSelectedBriefId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeOrg || !projectId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/projects/${projectId}`);
      const json = await res.json();
      if (json.success) {
        setProject(json.data.project);
        const list: BriefVersion[] = json.data.briefs ?? [];
        setBriefs(list);
        setSelectedBriefId((prev) => prev ?? list[0]?.id ?? null);
        setScopeChanges(json.data.scopeChanges ?? []);
        setActivity(json.data.activity ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeOrg, projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (status: string) => {
    if (!activeOrg || !projectId) return;
    const res = await fetch(`/api/orgs/${activeOrg.id}/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify("success", "Project status updated");
      await load();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-xs text-slate-500 gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-royal" />
        Loading project...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-8 text-sm text-rose-700">Project not found.</div>
    );
  }

  const activeBrief = briefs.find((b) => b.id === selectedBriefId) ?? briefs[0];
  const canWrite = activeOrg && activeOrg.role !== "viewer";

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/app/projects"
            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-royal">
              Project Brief Versions & Scope Control
            </p>
            <h1 className="text-xl font-bold text-navy">{project.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            disabled={!canWrite}
            value={project.status}
            onChange={(e) => void handleStatusChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold capitalize text-navy disabled:opacity-60"
          >
            <option value="scoping">scoping</option>
            <option value="active">active</option>
            <option value="on_hold">on hold</option>
            <option value="completed">completed</option>
            <option value="cancelled">cancelled</option>
          </select>

          {activeBrief && activeOrg && (
            <>
              <a
                href={`/api/orgs/${activeOrg.id}/projects/${project.id}/briefs/${activeBrief.id}/export?format=markdown`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <Download className="h-3.5 w-3.5 text-teal-400" />
                Export .md
              </a>
              <a
                href={`/api/orgs/${activeOrg.id}/projects/${project.id}/briefs/${activeBrief.id}/export?format=json`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy hover:bg-slate-50"
              >
                <FileJson className="h-3.5 w-3.5 text-royal" />
                Export JSON
              </a>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Brief version content */}
        <div className="lg:col-span-8 space-y-4">
          {/* Version selector */}
          <div className="flex flex-wrap items-center gap-2">
            {briefs.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBriefId(b.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeBrief?.id === b.id
                    ? "bg-navy text-white"
                    : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {b.is_locked && <Lock className="h-3 w-3 text-teal-400" />}
                v{b.version_number}
              </button>
            ))}
          </div>

          {activeBrief && (
            <div className="space-y-3">
              {activeBrief.sections_json.map((s) => (
                <section
                  key={s.key}
                  className={`rounded-2xl border p-5 ${
                    s.isTbc
                      ? "border-amber-200 bg-amber-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-navy">{s.title}</h2>
                    {s.isTbc && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        To be confirmed
                      </span>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {s.content}
                  </p>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Scope changes & Activity history */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <GitCompareArrows className="h-3.5 w-3.5 text-royal" />
              Latest Scope Changes
            </h2>
            {scopeChanges.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                No scope changes yet — Brief v1 matches approved baseline.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {scopeChanges.map((ch) => (
                  <li
                    key={ch.sectionKey}
                    className="rounded-lg bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200"
                  >
                    <p className="font-bold text-navy">{ch.sectionTitle}</p>
                    <p className="text-[11px] capitalize text-royal">{ch.changeType.replace("_", " ")}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Activity className="h-3.5 w-3.5 text-teal-600" />
              Activity History
            </h2>
            {activity.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">No events logged yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5 border-l-2 border-slate-200 pl-3">
                {activity.map((a) => (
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
