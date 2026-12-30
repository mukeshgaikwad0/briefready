"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Button, Card, EmptyState, PageHeader, TableSkeleton } from "@/components/ui";
import { useWorkspace } from "@/context/WorkspaceContext";
import type { WorkspaceNotification } from "@/modules/workspace/types";

export default function NotificationsPage() {
  const { activeOrg, refreshUnreadCount } = useWorkspace();
  const [items, setItems] = useState<WorkspaceNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/orgs/${activeOrg.id}/notifications`);
      const json = await res.json();
      if (json.success) setItems(json.data.notifications ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeOrg]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id?: string) => {
    if (!activeOrg) return;
    await fetch(`/api/orgs/${activeOrg.id}/notifications`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { notificationId: id } : { markAll: true }),
    });
    await load();
    await refreshUnreadCount(activeOrg.id);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <PageHeader
        eyebrow="Inbox Alerts"
        title="Notifications"
        description="Alerts for new requests, client replies, assignments, detected conflicts, and ready briefs."
        actions={
          items.some((n) => !n.read_at) ? (
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<CheckCheck className="h-3.5 w-3.5 text-teal-600" />}
              onClick={() => void markRead()}
            >
              Mark all read
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <Card>
          <TableSkeleton rows={4} />
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="All caught up"
          description="You have no notifications right now."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n.id}
              className={`flex flex-wrap items-start justify-between gap-3 p-4 ${
                n.read_at ? "bg-white" : "border-blue-200 bg-blue-50/35"
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    n.read_at ? "bg-slate-200" : "bg-royal"
                  }`}
                />
                <div>
                  <p className="text-[13.5px] font-semibold text-navy">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>}
                  <p className="mt-1 tabular-nums text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {n.link_path && (
                  <Link href={n.link_path}>
                    <Button size="xs">Open</Button>
                  </Link>
                )}
                {!n.read_at && (
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => void markRead(n.id)}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
