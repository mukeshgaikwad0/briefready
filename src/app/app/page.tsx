"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  Inbox,
  Sparkles,
  UserX,
  Users,
} from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  KpiCard,
  KpiSkeletonGrid,
  PageHeader,
  TableSkeleton,
} from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  CHANNEL_LABELS,
  DashboardSummary,
  PRIORITY_STYLES,
  REQUEST_STATUS_LABELS,
  REQUEST_STATUS_STYLES,
} from "@/modules/workspace/types";

export default function AgencyDashboardPage() {
  const { activeOrg } = useWorkspace();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeOrg) return;
    setLoading(true);
    setError(null);
    fetch(`/api/orgs/${activeOrg.id}/dashboard`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) {
          setError(json?.error?.message || "Failed to load dashboard.");
          return;
        }
        setData(json.data);
      })
      .catch(() => setError("Network error loading dashboard."))
      .finally(() => setLoading(false));
  }, [activeOrg]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <PageHeader
        eyebrow={`${activeOrg?.name ?? "Agency"} · Overview`}
        title="Agency Dashboard"
        description={
          data
            ? `Real-time multi-tenant scope pipeline across ${data.counts.clients} client${
                data.counts.clients === 1 ? "" : "s"
              }.`
            : "Real-time multi-tenant scope pipeline across your clients and team."
        }
        actions={
          <>
            <Link href="/input">
              <Button variant="secondary" size="sm" iconLeft={<Sparkles className="h-3.5 w-3.5 text-royal" />}>
                Manual Analyzer
              </Button>
            </Link>
            <Link href="/app/inbox">
              <Button size="sm" iconRight={<ArrowRight className="h-3.5 w-3.5" />}>
                Open Inbox
              </Button>
            </Link>
          </>
        }
      />

      {loading ? (
        <>
          <KpiSkeletonGrid count={6} />
          <Card>
            <TableSkeleton rows={5} />
          </Card>
        </>
      ) : error || !data ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || "No dashboard data returned."}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            <KpiCard
              label="Total Requests"
              value={data.counts.total}
              icon={<Inbox className="h-3.5 w-3.5" />}
              tone="bg-slate-100 text-navy"
            />
            <KpiCard
              label="New"
              value={data.counts.new}
              icon={<Clock className="h-3.5 w-3.5" />}
              tone="bg-blue-50 text-royal"
            />
            <KpiCard
              label="Unassigned"
              value={data.counts.unassigned}
              icon={<UserX className="h-3.5 w-3.5" />}
              tone="bg-amber-50 text-amber-700"
            />
            <KpiCard
              label="Under Review"
              value={data.counts.needs_review}
              icon={<Sparkles className="h-3.5 w-3.5" />}
              tone="bg-indigo-50 text-indigo-700"
            />
            <KpiCard
              label="Brief Ready"
              value={data.counts.brief_ready}
              icon={<FileCheck2 className="h-3.5 w-3.5" />}
              tone="bg-teal-50 text-teal-700"
            />
            <KpiCard
              label="Approved"
              value={data.counts.approved}
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              tone="bg-emerald-50 text-emerald-700"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>Recent Requests</CardTitle>
                <Link href="/app/inbox" className="text-xs font-semibold text-royal hover:underline">
                  View all →
                </Link>
              </CardHeader>
              <CardContent className="p-3">
                {data.recent_requests.length === 0 ? (
                  <EmptyState
                    icon={<Users className="h-5 w-5" />}
                    title="No requests yet"
                    description="Create your first client request from the Unified Requests Inbox or share your public portal."
                    action={
                      <Link href="/app/inbox">
                        <Button size="sm">Go to Inbox</Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.recent_requests.map((r) => (
                      <Link
                        key={r.id}
                        href={`/app/requests/${r.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-3 transition hover:bg-slate-50/80"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-navy">
                            {r.title}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-slate-500">
                            {r.client_name} · {CHANNEL_LABELS[r.source_channel]} ·{" "}
                            <span className="tabular-nums">
                              {new Date(r.created_at).toLocaleDateString()}
                            </span>
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_STYLES[r.priority]}`}
                          >
                            {r.priority}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${REQUEST_STATUS_STYLES[r.status]}`}
                          >
                            {REQUEST_STATUS_LABELS[r.status]}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <Activity className="h-4 w-4 text-teal-600" />
                  Activity Timeline
                </CardTitle>
                <Link href="/app/activity" className="text-xs font-semibold text-royal hover:underline">
                  Full log
                </Link>
              </CardHeader>
              <CardContent>
                {data.recent_activity.length === 0 ? (
                  <p className="text-xs text-slate-400">No activity recorded yet.</p>
                ) : (
                  <ol className="space-y-3.5 border-l-2 border-slate-100 pl-4">
                    {data.recent_activity.map((item) => (
                      <li key={item.id} className="relative">
                        <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-teal-500 ring-4 ring-white" />
                        <p className="text-[12px] font-semibold text-navy">
                          {item.actor_name}{" "}
                          <span className="font-mono text-[11px] font-medium text-royal">
                            {item.action}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {new Date(item.created_at).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
