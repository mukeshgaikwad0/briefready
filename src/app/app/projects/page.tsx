"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  TableSkeleton,
} from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";

interface ProjectRow {
  id: string;
  name: string;
  client_name: string;
  status: string;
  approved_budget: number | null;
  currency: string;
  target_launch_date: string | null;
  latest_brief_version: number;
  created_at: string;
}

const STATUS_BADGE: Record<string, string> = {
  scoping: "bg-blue-50 text-royal ring-blue-200",
  active: "bg-teal-50 text-teal-800 ring-teal-200",
  on_hold: "bg-amber-50 text-amber-800 ring-amber-200",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
};

export default function ProjectsPage() {
  const { activeOrg } = useWorkspace();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeOrg) return;
    setLoading(true);
    fetch(`/api/orgs/${activeOrg.id}/projects`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setProjects(json.data.projects ?? []);
      })
      .finally(() => setLoading(false));
  }, [activeOrg]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <PageHeader
        eyebrow="Delivery & Scope Tracking"
        title="Projects"
        description="Converted client requests with locked brief versions and deterministic scope-change history."
      />

      {loading ? (
        <Card>
          <TableSkeleton rows={4} />
        </Card>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-5 w-5" />}
          title="No converted projects yet"
          description="Mark a request Brief Ready or Approved inside the Unified Inbox, then convert it into a project."
          action={
            <Link href="/app/inbox">
              <Button size="sm">Go to Inbox</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/app/projects/${p.id}`}>
              <Card hoverable className="p-5 h-full flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-navy">
                      {p.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">{p.client_name}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold capitalize ring-1 ring-inset ${
                      STATUS_BADGE[p.status] ?? "bg-slate-100 text-slate-700 ring-slate-200"
                    }`}
                  >
                    {p.status.replace("_", " ")}
                  </span>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3.5 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400">Latest Brief</span>
                    <p className="tabular-nums font-bold text-navy">v{p.latest_brief_version}</p>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Approved Budget</span>
                    <p className="tabular-nums font-bold text-navy">
                      {p.approved_budget != null
                        ? `${p.currency} ${Number(p.approved_budget).toLocaleString()}`
                        : "To be confirmed"}
                    </p>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
