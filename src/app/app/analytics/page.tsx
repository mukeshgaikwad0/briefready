"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Briefcase, Sparkles, TrendingUp } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  KpiCard,
  KpiSkeletonGrid,
  PageHeader,
} from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";

interface AnalyticsData {
  summary: {
    totalRequests: number;
    totalProjects: number;
    approvedOrConverted: number;
    conversionRatePct: number;
    totalAnalyses: number;
    totalConflicts: number;
    unresolvedConflicts: number;
    totalApprovedBudget: number;
  };
  statusBreakdown: Record<string, number>;
  channelBreakdown: Record<string, number>;
  languageBreakdown: Record<string, number>;
  projectStatusBreakdown: Record<string, number>;
}

function BreakdownCard({
  title,
  data,
  barColor = "bg-royal",
}: {
  title: string;
  data: Record<string, number>;
  barColor?: string;
}) {
  const entries = Object.entries(data);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  const max = Math.max(1, ...entries.map(([, v]) => v));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <span className="tabular-nums text-[11px] font-semibold text-slate-400">
          {total} total
        </span>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-xs text-slate-400">No records yet.</p>
        ) : (
          <div className="space-y-3">
            {entries.map(([key, value]) => (
              <div key={key}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium capitalize text-slate-700">
                    {key.replace("_", " ")}
                  </span>
                  <span className="tabular-nums font-semibold text-navy">
                    {value}{" "}
                    <span className="font-normal text-slate-400">
                      ({total > 0 ? Math.round((value / total) * 100) : 0}%)
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${Math.round((value / max) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AgencyAnalyticsPage() {
  const { activeOrg } = useWorkspace();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeOrg) return;
    setLoading(true);
    fetch(`/api/orgs/${activeOrg.id}/analytics`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setData(json.data);
      })
      .finally(() => setLoading(false));
  }, [activeOrg]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <PageHeader
        eyebrow="Insights"
        title="Agency Analytics"
        description="Tenant-isolated conversion funnel, intake channels, client language mix, and scope conflict metrics."
      />

      {loading || !data ? (
        <KpiSkeletonGrid count={4} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <KpiCard
              label="Conversion Rate"
              value={`${data.summary.conversionRatePct}%`}
              sublabel={`${data.summary.approvedOrConverted} of ${data.summary.totalRequests} requests`}
              icon={<TrendingUp className="h-3.5 w-3.5" />}
              tone="bg-teal-50 text-teal-700"
            />
            <KpiCard
              label="Active Projects"
              value={data.summary.totalProjects}
              sublabel={`Approved budget: $${data.summary.totalApprovedBudget.toLocaleString()}`}
              icon={<Briefcase className="h-3.5 w-3.5" />}
              tone="bg-blue-50 text-royal"
            />
            <KpiCard
              label="AI Analyses Run"
              value={data.summary.totalAnalyses}
              sublabel="Versioned & verified"
              icon={<Sparkles className="h-3.5 w-3.5" />}
              tone="bg-indigo-50 text-indigo-700"
            />
            <KpiCard
              label="Open Conflicts"
              value={data.summary.unresolvedConflicts}
              sublabel={`of ${data.summary.totalConflicts} detected`}
              icon={<AlertTriangle className="h-3.5 w-3.5" />}
              tone="bg-rose-50 text-rose-700"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <BreakdownCard title="Requests by Status" data={data.statusBreakdown} barColor="bg-royal" />
            <BreakdownCard title="Intake by Source Channel" data={data.channelBreakdown} barColor="bg-teal-500" />
            <BreakdownCard title="Client Language Mix" data={data.languageBreakdown} barColor="bg-violet-500" />
            <BreakdownCard title="Projects by Status" data={data.projectStatusBreakdown} barColor="bg-navy" />
          </div>
        </>
      )}
    </div>
  );
}
