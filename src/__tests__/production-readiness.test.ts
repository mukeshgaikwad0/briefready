import { describe, expect, it } from "vitest";
import { ingestExternalInboundMessage } from "@/modules/integrations/ingest";
import {
  computeAgencyAnalytics,
  diffBriefVersions,
  redactLogPayload,
  renderVersionedBriefMarkdown,
} from "@/modules/projects/service";

describe("Projects, Versioned Briefs, Scope Diffs & Exports", () => {
  it("computes deterministic scope-change diffs between brief versions", () => {
    const v1 = [
      { key: "deliverables", title: "Deliverables", content: "Web app", isTbc: false },
      { key: "budget", title: "Budget", content: "To be confirmed", isTbc: true },
      { key: "legacy", title: "Legacy", content: "Old item", isTbc: false },
    ];
    const v2 = [
      { key: "deliverables", title: "Deliverables", content: "Web app + Admin panel", isTbc: false },
      { key: "budget", title: "Budget", content: "$25,000 fixed", isTbc: false },
      { key: "compliance", title: "Compliance", content: "SOC 2 Type II", isTbc: false },
    ];

    const diff = diffBriefVersions(v1, v2);
    expect(diff.find((d) => d.sectionKey === "deliverables")?.changeType).toBe("modified");
    expect(diff.find((d) => d.sectionKey === "budget")?.changeType).toBe("confirmed_change");
    expect(diff.find((d) => d.sectionKey === "compliance")?.changeType).toBe("added");
    expect(diff.find((d) => d.sectionKey === "legacy")?.changeType).toBe("removed");
  });

  it("renders clean Markdown export for versioned briefs with locked indicator", () => {
    const md = renderVersionedBriefMarkdown({
      projectName: "Northstar CRM",
      briefTitle: "Approved Scope Brief",
      versionNumber: 2,
      isLocked: true,
      approvedBudget: 25000,
      currency: "USD",
      targetLaunchDate: "2027-06-30",
      sections: [{ title: "Deliverables", content: "• Onboarding wizard", isTbc: false }],
      checklist: [{ text: "Verify SSO", checked: true }],
      createdAt: "2026-12-30T00:00:00Z",
    });

    expect(md).toContain("v2 (Approved / Locked)");
    expect(md).toContain("USD 25,000");
    expect(md).toContain("2027-06-30");
    expect(md).toContain("- [x] Verify SSO");
  });

  it("computes accurate agency analytics without leaking raw text", () => {
    const analytics = computeAgencyAnalytics({
      requests: [
        { status: "new", detected_language: "en", channel: "email", created_at: "2026-12-29" },
        { status: "approved", detected_language: "hinglish", channel: "whatsapp", created_at: "2026-12-29" },
        { status: "converted", detected_language: "en", channel: "portal", created_at: "2026-12-30" },
        { status: "conflict", detected_language: "en", channel: "manual", created_at: "2026-12-30" },
      ],
      projects: [
        { status: "active", approved_budget: 20000 },
        { status: "scoping", approved_budget: 15000 },
      ],
      analysesCount: 5,
      conflictsCount: 3,
      unresolvedConflictsCount: 1,
    });

    expect(analytics.summary.conversionRatePct).toBe(50);
    expect(analytics.summary.totalApprovedBudget).toBe(35000);
    expect(analytics.languageBreakdown.hinglish).toBe(1);
    expect(analytics.channelBreakdown.whatsapp).toBe(1);
    expect(analytics.summary.unresolvedConflicts).toBe(1);
  });

  it("redacts raw confidential fields from structured log payloads", () => {
    const safe = redactLogPayload({
      requestId: "r-1",
      body_immutable: "TOP SECRET CLIENT BRIEF",
      clientText: "SENSITIVE DATA",
      accessToken: "EAAG...",
      webhookSecret: "whsec_...",
      status: "processed",
    });
    expect(safe.body_immutable).toBe("[REDACTED]");
    expect(safe.clientText).toBe("[REDACTED]");
    expect(safe.accessToken).toBe("[REDACTED]");
    expect(safe.webhookSecret).toBe("[REDACTED]");
    expect(safe.status).toBe("processed");
  });
});

describe("Webhook duplicate-event idempotency pipeline", () => {
  function makeInMemoryWebhookAdmin() {
    const webhookEvents = new Set<string>();
    const clients: any[] = [];
    const requests: any[] = [];
    const messages: any[] = [];
    const notifications: any[] = [];
    const activityLogs: any[] = [];
    let seq = 1;

    const makeBuilder = (table: string) => {
      const filters: Array<(row: any) => boolean> = [];
      let pendingInsert: any = null;
      let pendingUpdate: any = null;
      const b: any = {
        select() { return b; },
        eq(col: string, val: any) { filters.push((r) => r[col] === val); return b; },
        ilike(col: string, val: string) { filters.push((r) => String(r[col] ?? "").toLowerCase() === val.toLowerCase()); return b; },
        in(col: string, vals: any[]) { filters.push((r) => vals.includes(r[col])); return b; },
        order() { return b; },
        limit() { return b; },
        insert(row: any) {
          if (table === "webhook_events") {
            const key = `${row.provider}:${row.idempotency_key}`;
            if (webhookEvents.has(key)) {
              return { error: { code: "23505", message: "duplicate key" } };
            }
            webhookEvents.add(key);
            return { error: null };
          }
          if (Array.isArray(row)) {
            if (table === "notifications") notifications.push(...row);
            return { error: null };
          }
          pendingInsert = { id: `${table}-${seq++}`, ...row };
          if (table === "clients") clients.push(pendingInsert);
          if (table === "requests") requests.push(pendingInsert);
          if (table === "messages") messages.push(pendingInsert);
          if (table === "activity_logs") activityLogs.push(pendingInsert);
          return b;
        },
        update(patch: any) { pendingUpdate = patch; return b; },
        async maybeSingle() {
          const src = table === "clients" ? clients : table === "messages" ? messages : table === "requests" ? requests : [];
          return { data: src.find((r) => filters.every((f) => f(r))) ?? null, error: null };
        },
        async single() {
          return { data: pendingInsert, error: null };
        },
        then(resolve: any) {
          if (table === "organization_members") {
            return Promise.resolve({ data: [{ user_id: "owner-1", role: "owner" }], error: null }).then(resolve);
          }
          if (pendingUpdate) {
            return Promise.resolve({ data: null, error: null }).then(resolve);
          }
          return Promise.resolve({ data: pendingInsert ? [pendingInsert] : [], error: null }).then(resolve);
        },
      };
      return b;
    };

    return {
      admin: { from: makeBuilder },
      clients,
      requests,
      messages,
      notifications,
      activityLogs,
    };
  }

  it("processes the first webhook event and safely deduplicates replays with zero duplicate records", async () => {
    const store = makeInMemoryWebhookAdmin();
    const evt = {
      organizationId: "org-a",
      integrationId: "int-1",
      provider: "email_resend" as const,
      channel: "email" as const,
      idempotencyKey: "email:evt_replay_1",
      externalMessageId: "<msg-1@client.test>",
      clientEmail: "maya@acme.test",
      clientName: "Maya",
      subjectOrTitle: "Redesign Portal",
      bodyText: "We need SSO and CSV export.",
      receivedAt: "2026-12-30T00:00:00Z",
      rawPayload: { eventId: "evt_replay_1" },
    };

    const first = await ingestExternalInboundMessage(store.admin, evt);
    const second = await ingestExternalInboundMessage(store.admin, evt);
    const third = await ingestExternalInboundMessage(store.admin, evt);

    expect(first.status).toBe("processed");
    expect(second.status).toBe("duplicate");
    expect(third.status).toBe("duplicate");
    expect(store.requests).toHaveLength(1);
    expect(store.messages).toHaveLength(1);
    expect(store.notifications).toHaveLength(1);
    expect(store.notifications[0].type).toBe("request_new");
  });
});
