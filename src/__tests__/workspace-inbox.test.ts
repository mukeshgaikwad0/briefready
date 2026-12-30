import { describe, expect, it } from "vitest";
import { filterInboxRequests, type InboxRequestRow } from "@/modules/workspace/types";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const rows: InboxRequestRow[] = [
  {
    id: "1",
    title: "Bakery Store",
    status: "new",
    priority: "high",
    detected_language: "hinglish",
    source_channel: "whatsapp",
    client_id: "c1",
    client_name: "Crumb & Co",
    assignee_user_id: null,
    assignee_name: null,
    created_at: "2026-12-30T00:00:00Z",
    updated_at: "2026-12-30T00:00:00Z",
  },
  {
    id: "2",
    title: "SaaS Redesign",
    status: "needs_review",
    priority: "normal",
    detected_language: "en",
    source_channel: "email",
    client_id: "c2",
    client_name: "Northstar",
    assignee_user_id: ME,
    assignee_name: "Alex",
    created_at: "2026-12-29T00:00:00Z",
    updated_at: "2026-12-29T00:00:00Z",
  },
  {
    id: "3",
    title: "Vendor Portal",
    status: "awaiting_client",
    priority: "urgent",
    detected_language: "en",
    source_channel: "portal",
    client_id: "c3",
    client_name: "Meridian",
    assignee_user_id: OTHER,
    assignee_name: "Maya",
    created_at: "2026-12-28T00:00:00Z",
    updated_at: "2026-12-28T00:00:00Z",
  },
  {
    id: "4",
    title: "Brand Kit Brief",
    status: "brief_ready",
    priority: "normal",
    detected_language: "en",
    source_channel: "manual",
    client_id: "c4",
    client_name: "PeakForm",
    assignee_user_id: ME,
    assignee_name: "Alex",
    created_at: "2026-12-27T00:00:00Z",
    updated_at: "2026-12-27T00:00:00Z",
  },
  {
    id: "5",
    title: "Q1 Landing Page",
    status: "approved",
    priority: "low",
    detected_language: "en",
    source_channel: "email",
    client_id: "c5",
    client_name: "Lumen",
    assignee_user_id: OTHER,
    assignee_name: "Maya",
    created_at: "2026-12-26T00:00:00Z",
    updated_at: "2026-12-26T00:00:00Z",
  },
  {
    id: "6",
    title: "Old Proposal",
    status: "archived",
    priority: "low",
    detected_language: "en",
    source_channel: "manual",
    client_id: "c6",
    client_name: "Legacy Co",
    assignee_user_id: null,
    assignee_name: null,
    created_at: "2026-12-20T00:00:00Z",
    updated_at: "2026-12-20T00:00:00Z",
  },
];

describe("Unified Requests Inbox — all 9 filters & search", () => {
  it("filters every required inbox view accurately", () => {
    expect(filterInboxRequests(rows, "all", ME)).toHaveLength(6);
    expect(filterInboxRequests(rows, "new", ME).map((r) => r.id)).toEqual(["1"]);
    expect(filterInboxRequests(rows, "unassigned", ME).map((r) => r.id)).toEqual(["1", "6"]);
    expect(filterInboxRequests(rows, "assigned_to_me", ME).map((r) => r.id)).toEqual(["2", "4"]);
    expect(filterInboxRequests(rows, "needs_review", ME).map((r) => r.id)).toEqual(["2"]);
    expect(filterInboxRequests(rows, "awaiting_client", ME).map((r) => r.id)).toEqual(["3"]);
    expect(filterInboxRequests(rows, "brief_ready", ME).map((r) => r.id)).toEqual(["4"]);
    expect(filterInboxRequests(rows, "approved", ME).map((r) => r.id)).toEqual(["5"]);
    expect(filterInboxRequests(rows, "archived", ME).map((r) => r.id)).toEqual(["6"]);
  });

  it("supports search across client name, request title, source channel, and assignee", () => {
    expect(filterInboxRequests(rows, "all", ME, "whatsapp").map((r) => r.id)).toEqual(["1"]);
    expect(filterInboxRequests(rows, "all", ME, "northstar").map((r) => r.id)).toEqual(["2"]);
    expect(filterInboxRequests(rows, "all", ME, "maya").map((r) => r.id)).toEqual(["3", "5"]);
  });
});
