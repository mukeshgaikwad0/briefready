# BriefReady Technical Architecture & Deployment Guide

## 1. Architecture Overview
BriefReady is a **Next.js 15 App Router modular monolith** using TypeScript (`strict: true`), Tailwind CSS v4, Zod, Google GenAI SDK (`@google/genai`), and Supabase (PostgreSQL + Auth + RLS).

Two coexisting modes share one deterministic AI & verification engine:
- **Standalone MVP (`/`, `/input`, `/analysis`, `/brief`, `/questions`, `/reply`):** Zero login, ephemeral `sessionStorage`, powered by stateless `POST /api/analyze` and `POST /api/reply`.
- **Multi-Tenant Agency Platform (`/app/*`, `/request/[orgSlug]`, `/invite/[token]`):** Authenticated multi-org workspace with 22 PostgreSQL tables, RLS policies, composite cross-tenant foreign keys, immutable inbound messages, versioned briefs, RBAC, optional Email/WhatsApp webhooks, analytics, and data retention controls.

## 2. Database Migrations
Run in exact order against Supabase PostgreSQL:
1. `supabase/migrations/0001_initial_schema.sql` — 22 UUID-keyed tables + indexes
2. `supabase/migrations/0002_rls_policies.sql` — `is_org_member()`, `has_org_role()`, RLS on all 22 tables
3. `supabase/migrations/0003_triggers_and_functions.sql` — `updated_at`, auto-profile, immutable inbound messages, last-owner protection, finding evidence guardrail
4. `supabase/migrations/0004_cross_tenant_fk_isolation.sql` — composite `(organization_id, id)` FKs + atomic `create_organization_with_owner` RPC
5. `supabase/migrations/0005_workspace_status_brief_ready.sql` — adds `'brief_ready'` request status
6. `supabase/migrations/0006_notifications_brief_ready.sql` — adds `'brief_ready'` notification type + webhook indexes

Verify tenant isolation on a real Postgres database:
```bash
supabase db push
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_isolation.test.sql
```

## 3. Production Environment Variables (Vercel)
Copy `.env.example` — **never** prefix server secrets with `NEXT_PUBLIC_`:
- `GEMINI_API_KEY` *(required for live Gemini; deterministic fallback works without it)*
- `GEMINI_MODEL` *(default: `gemini-2.5-flash`)*
- `NEXT_PUBLIC_SUPABASE_URL` *(public)*
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(public; protected by RLS)*
- `SUPABASE_SERVICE_ROLE_KEY` *(server-only; used strictly in verified webhooks, public portal intake, invite accept, and owner retention purge)*
- `INTEGRATIONS_ENCRYPTION_KEY` *(32-byte base64 AES-256-GCM key)*
- Optional: `RESEND_WEBHOOK_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`

## 4. Security Controls
- **No secret leakage:** `server-only` guards on `src/lib/supabase/{server,admin}.ts`, `src/modules/auth/tenancy.ts`, and `src/modules/integrations/crypto.ts`. Automated Vitest scan blocks secret references inside `"use client"` files.
- **Evidence integrity:** Every `Confirmed` / `Unclear` finding requires a deterministically verified verbatim quote with `[start, end)` offsets calculated in code. AI-supplied offsets are rejected via Zod `.strict()`.
- **Prompt-injection hardening:** Randomized per-request nonce delimiters wrap untrusted client messages and replies.
- **Webhook security:** Constant-time HMAC-SHA256 verification, `256 KB` payload cap, idempotent `webhook_events` deduplication (`UNIQUE(provider, idempotency_key)`), executable attachment blocking, and zero automated AI sends to clients.
- **HTTP security headers:** `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on all APIs.
- **No raw confidential logging:** `redactLogPayload()` strips message bodies and credentials before logging.

## 5. Testing Commands
```bash
npx tsc --noEmit     # Strict TypeScript verification
npm test             # Vitest unit, AI guardrail, RBAC, isolation, portal & webhook dedupe suite
npm run build        # Full Next.js production build
```

## 6. Deploying to Vercel
1. Connect repository to Vercel (`vercel.json` is preconfigured with `maxDuration: 30` on AI/portal routes).
2. Add all environment variables under **Project Settings → Environment Variables**.
3. Apply `supabase/migrations/0001..0006` to production Supabase.
4. Run `supabase/tests/rls_isolation.test.sql` against staging before switching live traffic.
5. Verify `/`, `/input`, `/api/analyze`, `/app`, and `/request/<org-slug>` post-deploy.
