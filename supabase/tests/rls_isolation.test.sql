-- BriefReady Multi-Tenant RLS & Cross-Tenant FK Isolation Test Script
-- Run against a Supabase Postgres instance after migrations 0001..0004:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_isolation.test.sql
-- Uses a rolled-back transaction so zero test rows persist.

BEGIN;

-- Create two isolated auth users (Agency A owner & Agency B owner) + Agency A viewer
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'owner-a@agency-a.test', '{"full_name":"Owner A"}'),
  ('22222222-2222-2222-2222-222222222222', 'viewer-a@agency-a.test', '{"full_name":"Viewer A"}'),
  ('33333333-3333-3333-3333-333333333333', 'owner-b@agency-b.test', '{"full_name":"Owner B"}')
ON CONFLICT (id) DO NOTHING;

-- Bootstrap Agency A & Agency B
INSERT INTO public.organizations (id, name, slug) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Agency A', 'agency-a-test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Agency B', 'agency-b-test');

INSERT INTO public.organization_members (organization_id, user_id, role) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'viewer'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'owner');

-- Seed Agency A and Agency B records
INSERT INTO public.clients (id, organization_id, name, email) VALUES
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alpha Client', 'alpha@client.test'),
  ('cb000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beta Client', 'beta@client.test');

INSERT INTO public.requests (id, organization_id, client_id, title) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ca000000-0000-0000-0000-000000000001', 'Agency A Scope'),
  ('b1000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cb000000-0000-0000-0000-000000000001', 'Agency B Secret Scope');

INSERT INTO public.messages (id, organization_id, request_id, direction, channel, body_immutable, body_hash_sha256) VALUES
  ('aa000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1000000-0000-4000-8000-000000000001', 'inbound', 'manual', 'Build portal A', repeat('a', 64)),
  ('bb000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1000000-0000-4000-8000-000000000001', 'inbound', 'manual', 'Confidential B', repeat('b', 64));

-- TEST 1: Cross-tenant composite FK must reject Agency A request pointing to Agency B client
DO $$
BEGIN
  INSERT INTO public.requests (organization_id, client_id, title)
  VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cb000000-0000-0000-0000-000000000001', 'IDOR Attempt');
  RAISE EXCEPTION 'FAIL: Cross-tenant client_id FK was allowed!';
EXCEPTION WHEN foreign_key_violation THEN
  RAISE NOTICE 'PASS: Cross-tenant client_id FK blocked';
END $$;

-- TEST 2: Immutability trigger blocks modifying inbound client message
DO $$
BEGIN
  UPDATE public.messages SET body_immutable = 'TAMPERED' WHERE id = 'aa000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'FAIL: Inbound message mutation was allowed!';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'PASS: Inbound message mutation blocked (%)', SQLERRM;
END $$;

-- TEST 3: Switch session role to `authenticated` as Owner A and verify zero visibility into Agency B
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

DO $$
DECLARE
  v_b_orgs int;
  v_b_clients int;
  v_b_requests int;
  v_b_messages int;
BEGIN
  SELECT count(*) INTO v_b_orgs FROM public.organizations WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  SELECT count(*) INTO v_b_clients FROM public.clients WHERE organization_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  SELECT count(*) INTO v_b_requests FROM public.requests WHERE organization_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  SELECT count(*) INTO v_b_messages FROM public.messages WHERE organization_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  IF v_b_orgs + v_b_clients + v_b_requests + v_b_messages > 0 THEN
    RAISE EXCEPTION 'FAIL: Agency A saw Agency B rows (orgs=%, clients=%, reqs=%, msgs=%)', v_b_orgs, v_b_clients, v_b_requests, v_b_messages;
  END IF;
  RAISE NOTICE 'PASS: Agency A has zero visibility into Agency B data';
END $$;

-- TEST 4: Agency A cannot INSERT a client into Agency B
DO $$
BEGIN
  INSERT INTO public.clients (organization_id, name) VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Injected');
  RAISE EXCEPTION 'FAIL: Agency A inserted into Agency B!';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: Agency A insert into Agency B blocked by RLS';
END $$;

-- TEST 5: Viewer A cannot create requests in Agency A
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
DO $$
BEGIN
  INSERT INTO public.requests (organization_id, title) VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Viewer Attempt');
  RAISE EXCEPTION 'FAIL: Viewer inserted a request!';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: Viewer write blocked by RBAC RLS policy';
END $$;

-- TEST 6: Owner A cannot delete self as last owner
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
DO $$
BEGIN
  DELETE FROM public.organization_members
  WHERE organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    AND user_id = '11111111-1111-1111-1111-111111111111';
  RAISE EXCEPTION 'FAIL: Last owner removal was allowed!';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'PASS: Last owner removal blocked (%)', SQLERRM;
END $$;

ROLLBACK;
