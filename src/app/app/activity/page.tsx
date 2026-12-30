"use client";

import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Card, CardContent, EmptyState, PageHeader, TableSkeleton } from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";
import type { WorkspaceActivityItem } from "@/modules/workspace/types";

export default function ActivityTimelinePage() {
  const { activeOrg } = useWorkspace();
  const [items, setItems] = useState<WorkspaceActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeOrg) return;
    setLoading(true);
    fetch(`/api/orgs/${activeOrg.id}/activity`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setItems(json.data.activity ?? []);
      })
      .finally(() => setLoading(false));
  }, [activeOrg]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <PageHeader
        eyebrow="Audit Trail"
        title="Activity Timeline"
        description={`Append-only record of requests, status changes, assignments, analyses, and edits in ${
          activeOrg?.name ?? "your workspace"
        }.`}
      />

      <Card>
        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No audit events yet"
              description="Important workspace actions appear here automatically."
            />
          </CardContent>
        ) : (
          <CardContent>
            <ol className="space-y-4 border-l-2 border-slate-100 pl-5">
              {items.map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-teal-500 ring-4 ring-white" />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[13px] font-semibold text-navy">
                      {a.actor_name}{" "}
                      <span className="font-mono text-[11.5px] font-semibold text-royal">
                        {a.action}
                      </span>
                    </p>
                    <span className="tabular-nums text-[11px] text-slate-400">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">
                    Entity: {a.entity_type} ·{" "}
                    <span className="font-mono">{a.entity_id.slice(0, 8)}…</span>
                  </p>
                </li>
              ))}
            </ol>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
