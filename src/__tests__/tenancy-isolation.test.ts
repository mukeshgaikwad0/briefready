import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  requireOrgMember,
  requireOrgRole,
} from "@/modules/auth/tenancy";
import {
  appendOrgMessage,
  assignOrgRequest,
  createOrgClient,
  createOrgRequestWithInitialMessage,
  listOrgActivityLogs,
  listOrgClients,
  listOrgRequests,
} from "@/modules/tenancy/service";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OWNER_A = "11111111-1111-4111-8111-111111111111";
const VIEWER_A = "22222222-2222-4222-8222-222222222222";
const OWNER_B = "33333333-3333-4333-8333-333333333333";
const CLIENT_A = "ca000000-0000-4000-8000-000000000001";
const CLIENT_B = "cb000000-0000-4000-8000-000000000001";
const REQ_A = "aa000000-0000-4000-8000-000000000001";
const REQ_B = "bb000000-0000-4000-8000-000000000001";

interface InMemoryDb {
  organization_members: Array<Record<string, any>>;
  clients: Array<Record<string, any>>;
  requests: Array<Record<string, any>>;
  messages: Array<Record<string, any>>;
  request_assignments: Array<Record<string, any>>;
  activity_logs: Array<Record<string, any>>;
}

function createFakeDb(): InMemoryDb {
  return {
    organization_members: [
      { id: "m1", organization_id: ORG_A, user_id: OWNER_A, role: "owner" },
      { id: "m2", organization_id: ORG_A, user_id: VIEWER_A, role: "viewer" },
      { id: "m3", organization_id: ORG_B, user_id: OWNER_B, role: "owner" },
    ],
    clients: [
      { id: CLIENT_A, organization_id: ORG_A, name: "Alpha Co", created_at: "2026-12-30T00:00:00Z" },
      { id: CLIENT_B, organization_id: ORG_B, name: "Beta Secret", created_at: "2026-12-30T00:00:00Z" },
    ],
    requests: [
      { id: REQ_A, organization_id: ORG_A, client_id: CLIENT_A, title: "Agency A Portal", created_at: "2026-12-30T00:00:00Z" },
      { id: REQ_B, organization_id: ORG_B, client_id: CLIENT_B, title: "Agency B Confidential", created_at: "2026-12-30T00:00:00Z" },
    ],
    messages: [],
    request_assignments: [],
    activity_logs: [],
  };
}

let seq = 100;
function nextUuid(): string {
  seq++;
  return `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
}

/**
 * Simulates a JWT-scoped Supabase client enforcing org-level filtering.
 */
function makeScopedClient(db: InMemoryDb, userId: string | null): any {
  const query = (table: keyof InMemoryDb) => {
    const filters: Array<(row: Record<string, any>) => boolean> = [];
    let pendingInsert: Record<string, any> | null = null;
    let isSingle = false;

    const builder: any = {
      select() {
        return builder;
      },
      insert(row: Record<string, any>) {
        pendingInsert = { id: row.id ?? nextUuid(), created_at: new Date().toISOString(), ...row };
        db[table].push(pendingInsert);
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return builder;
      },
      async maybeSingle() {
        const rows = db[table].filter((r) => filters.every((fn) => fn(r)));
        return { data: rows[0] ?? null, error: null };
      },
      async single() {
        isSingle = true;
        if (pendingInsert) {
          return { data: pendingInsert, error: null };
        }
        const rows = db[table].filter((r) => filters.every((fn) => fn(r)));
        return { data: rows[0] ?? null, error: rows[0] ? null : { message: "Not found" } };
      },
      then(resolve: any) {
        if (pendingInsert && !isSingle) {
          return Promise.resolve({ data: [pendingInsert], error: null }).then(resolve);
        }
        const rows = db[table].filter((r) => filters.every((fn) => fn(r)));
        return Promise.resolve({ data: rows, error: null }).then(resolve);
      },
    };
    return builder;
  };

  return {
    auth: {
      async getUser() {
        return userId
          ? { data: { user: { id: userId } }, error: null }
          : { data: { user: null }, error: { message: "No session" } };
      },
    },
    from: query,
  };
}

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectFiles(full));
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe("Multi-tenant isolation, RBAC & secret boundaries", () => {
  it("rejects invalid UUID organization IDs before querying DB", async () => {
    const db = createFakeDb();
    await expect(
      requireOrgMember("not-a-uuid", makeScopedClient(db, OWNER_A))
    ).rejects.toMatchObject({ code: "INVALID_ORG_ID", status: 400 });
  });

  it("rejects unauthenticated access with 401 UNAUTHENTICATED", async () => {
    const db = createFakeDb();
    await expect(
      requireOrgMember(ORG_A, makeScopedClient(db, null))
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      requireOrgMember(ORG_A, makeScopedClient(db, null))
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED", status: 401 });
  });

  it("prevents Agency A owner from reading Agency B clients, requests, or activity logs", async () => {
    const db = createFakeDb();
    const clientA = makeScopedClient(db, OWNER_A);

    await expect(listOrgClients(ORG_B, clientA)).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await expect(listOrgRequests(ORG_B, clientA)).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await expect(listOrgActivityLogs(ORG_B, clientA)).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });

    const aClients = await listOrgClients(ORG_A, clientA);
    expect(aClients).toHaveLength(1);
    expect((aClients[0] as { name: string }).name).toBe("Alpha Co");
  });

  it("blocks Agency A from creating a request referencing Agency B's client_id", async () => {
    const db = createFakeDb();
    const clientA = makeScopedClient(db, OWNER_A);

    await expect(
      createOrgRequestWithInitialMessage(
        ORG_A,
        {
          title: "IDOR attempt",
          clientId: CLIENT_B, // Agency B client!
          initialMessageBody: "Attempting cross-tenant link.",
        },
        clientA
      )
    ).rejects.toThrow("does not exist in this organization");
  });

  it("enforces RBAC: viewer can read but cannot write clients, messages, or assignments", async () => {
    const db = createFakeDb();
    const viewerClient = makeScopedClient(db, VIEWER_A);

    const reqs = await listOrgRequests(ORG_A, viewerClient);
    expect(reqs).toHaveLength(1);

    await expect(
      requireOrgRole(ORG_A, "member", viewerClient)
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(
      createOrgClient(ORG_A, { name: "Blocked Client" }, viewerClient)
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(
      appendOrgMessage(
        ORG_A,
        {
          requestId: REQ_A,
          direction: "inbound",
          channel: "manual",
          body: "Should fail",
        },
        viewerClient
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(
      assignOrgRequest(
        ORG_A,
        {
          requestId: REQ_A,
          assigneeUserId: OWNER_A,
        },
        viewerClient
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("blocks assigning an Agency B user to an Agency A request", async () => {
    const db = createFakeDb();
    const ownerA = makeScopedClient(db, OWNER_A);

    await expect(
      assignOrgRequest(
        ORG_A,
        {
          requestId: REQ_A,
          assigneeUserId: OWNER_B, // Agency B user!
        },
        ownerA
      )
    ).rejects.toThrow("not a member of this organization");
  });

  it("creates immutable SHA-256 hashed inbound messages and audit logs on valid writes", async () => {
    const db = createFakeDb();
    const ownerA = makeScopedClient(db, OWNER_A);

    const created = await createOrgRequestWithInitialMessage(
      ORG_A,
      {
        title: "Valid SaaS Redesign",
        clientId: CLIENT_A,
        initialMessageBody: "We need Google Workspace SSO and a 4-step wizard.",
        channel: "manual",
      },
      ownerA
    );

    expect(created.request.organization_id).toBe(ORG_A);
    expect(created.initialMessage.body_hash_sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(created.initialMessage.direction).toBe("inbound");
    expect(db.activity_logs.some((l) => l.action === "request.created" && l.organization_id === ORG_A)).toBe(true);
  });

  it("never exposes SUPABASE_SERVICE_ROLE_KEY or admin client in client components", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const files = collectFiles(srcDir);
    const leaks: string[] = [];

    for (const file of files) {
      if (file.includes(`${path.sep}__tests__${path.sep}`)) continue;
      const content = readFileSync(file, "utf8");
      const isClient = content.startsWith('"use client"') || content.startsWith("'use client'");
      if (
        isClient &&
        (content.includes("SUPABASE_SERVICE_ROLE_KEY") ||
          content.includes("supabase/admin") ||
          content.includes("GEMINI_API_KEY"))
      ) {
        leaks.push(path.relative(process.cwd(), file));
      }
      if (content.includes("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY")) {
        leaks.push(path.relative(process.cwd(), file));
      }
    }

    expect(leaks).toEqual([]);
  });
});
