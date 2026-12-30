-- BriefReady Multi-Tenant Agency Platform — Initial Schema (22 core tables)
-- Engine: Supabase PostgreSQL 15+
-- Rule: Every tenant-scoped table carries organization_id for direct indexed RLS checks.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  avatar_url text,
  default_org_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Organizations
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  plan_tier text NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'agency', 'enterprise')),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_default_org_fk
  FOREIGN KEY (default_org_id) REFERENCES public.organizations(id) ON DELETE SET NULL;

-- 3. Organization Members (RBAC source of truth)
CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'manager', 'member', 'viewer')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

-- 4. Invitations
CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'manager', 'member', 'viewer')),
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Clients
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  company text,
  email text,
  phone_e164 text,
  preferred_channel text NOT NULL DEFAULT 'manual' CHECK (preferred_channel IN ('manual', 'portal', 'email', 'whatsapp')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Request Sources
CREATE TABLE IF NOT EXISTS public.request_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('manual', 'portal', 'email', 'whatsapp')),
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Public Request Forms
CREATE TABLE IF NOT EXISTS public.public_request_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  title text NOT NULL,
  description text,
  fields_schema jsonb NOT NULL DEFAULT '[]'::jsonb,
  consent_required boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, slug)
);

-- 8. Requests
CREATE TABLE IF NOT EXISTS public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  source_id uuid REFERENCES public.request_sources(id) ON DELETE SET NULL,
  form_id uuid REFERENCES public.public_request_forms(id) ON DELETE SET NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'analyzing', 'needs_review', 'awaiting_client', 'conflict', 'approved', 'converted', 'archived')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  detected_language text NOT NULL DEFAULT 'en' CHECK (detected_language IN ('en', 'hinglish')),
  latest_analysis_id uuid,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Messages (inbound client messages are immutable via trigger + RLS)
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound_manual', 'system')),
  channel text NOT NULL CHECK (channel IN ('manual', 'portal', 'email', 'whatsapp')),
  external_message_id text,
  body_immutable text NOT NULL,
  body_hash_sha256 text NOT NULL,
  language_hint text,
  attachments_meta jsonb NOT NULL DEFAULT '[]'::jsonb,
  received_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS messages_external_dedupe_idx
  ON public.messages (organization_id, channel, external_message_id)
  WHERE external_message_id IS NOT NULL;

-- 10. Request Assignments
CREATE TABLE IF NOT EXISTS public.request_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  assignee_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_primary boolean NOT NULL DEFAULT false,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, assignee_user_id)
);

-- 11. Analyses (versioned AI/rules runs)
CREATE TABLE IF NOT EXISTS public.analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  trigger_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  version_number int NOT NULL CHECK (version_number >= 1),
  engine_used text NOT NULL CHECK (engine_used IN ('gemini', 'rules_only')),
  model_name text,
  fallback_used boolean NOT NULL DEFAULT false,
  requires_manual_review boolean NOT NULL DEFAULT true,
  validation_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  structured_domains jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, version_number)
);

ALTER TABLE public.requests
  ADD CONSTRAINT requests_latest_analysis_fk
  FOREIGN KEY (latest_analysis_id) REFERENCES public.analyses(id) ON DELETE SET NULL;

-- 12. Findings
CREATE TABLE IF NOT EXISTS public.findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  analysis_id uuid NOT NULL REFERENCES public.analyses(id) ON DELETE CASCADE,
  domain text CHECK (domain IN (
    'deliverables', 'features', 'constraints', 'deadlines',
    'responsibilities', 'design_requirements', 'acceptance_criteria'
  )),
  category text NOT NULL,
  title text NOT NULL,
  detail text NOT NULL,
  status text NOT NULL CHECK (status IN ('confirmed', 'unclear', 'missing')),
  original_ai_status text CHECK (original_ai_status IN ('confirmed', 'unclear', 'missing')),
  added_by_user boolean NOT NULL DEFAULT false,
  updated_from_reply boolean NOT NULL DEFAULT false,
  note text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Evidence (verbatim quotes with deterministic offsets)
CREATE TABLE IF NOT EXISTS public.evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  finding_id uuid NOT NULL REFERENCES public.findings(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  quote_text text NOT NULL,
  start_offset int NOT NULL CHECK (start_offset >= 0),
  end_offset int NOT NULL CHECK (end_offset > start_offset),
  match_type text NOT NULL DEFAULT 'exact'
    CHECK (match_type IN ('exact', 'case_insensitive', 'whitespace_normalized')),
  is_non_english boolean NOT NULL DEFAULT false,
  english_gloss text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Conflicts
CREATE TABLE IF NOT EXISTS public.conflicts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  analysis_id uuid NOT NULL REFERENCES public.analyses(id) ON DELETE CASCADE,
  original_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  reply_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  related_finding_id uuid REFERENCES public.findings(id) ON DELETE SET NULL,
  topic text NOT NULL,
  category text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
  original_quote text NOT NULL,
  reply_quote text NOT NULL,
  original_summary text NOT NULL,
  reply_summary text NOT NULL,
  explanation text NOT NULL,
  resolution text NOT NULL DEFAULT 'unresolved'
    CHECK (resolution IN ('unresolved', 'keep_original', 'accept_reply', 'ask_client')),
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 15. Client Questions
CREATE TABLE IF NOT EXISTS public.client_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  analysis_id uuid NOT NULL REFERENCES public.analyses(id) ON DELETE CASCADE,
  finding_id uuid REFERENCES public.findings(id) ON DELETE SET NULL,
  priority int NOT NULL CHECK (priority >= 1),
  question_text text NOT NULL,
  why_it_matters text NOT NULL,
  status_origin text NOT NULL CHECK (status_origin IN ('conflict', 'missing', 'unclear', 'custom')),
  added_by_user boolean NOT NULL DEFAULT false,
  is_answered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 16. Projects
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  origin_request_id uuid REFERENCES public.requests(id) ON DELETE SET NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'scoping'
    CHECK (status IN ('scoping', 'active', 'on_hold', 'completed', 'cancelled')),
  approved_budget numeric(12, 2),
  currency text NOT NULL DEFAULT 'USD',
  target_launch_date date,
  current_brief_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 17. Project Briefs (versioned)
CREATE TABLE IF NOT EXISTS public.project_briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  analysis_id uuid REFERENCES public.analyses(id) ON DELETE SET NULL,
  version_number int NOT NULL CHECK (version_number >= 1),
  title text NOT NULL,
  sections_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  checklist_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  markdown_snapshot text NOT NULL,
  is_locked boolean NOT NULL DEFAULT false,
  edited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, version_number)
);

ALTER TABLE public.projects
  ADD CONSTRAINT projects_current_brief_fk
  FOREIGN KEY (current_brief_id) REFERENCES public.project_briefs(id) ON DELETE SET NULL;

-- 18. Internal Comments (never visible to clients)
CREATE TABLE IF NOT EXISTS public.internal_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  mentioned_user_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 19. Activity Logs (append-only audit trail)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  diff_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 20. Integrations (credentials encrypted server-side)
CREATE TABLE IF NOT EXISTS public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('email_resend', 'email_postmark', 'whatsapp_meta')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'error')),
  display_address text,
  encrypted_credentials bytea,
  webhook_secret_hash text,
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 21. Webhook Events (idempotent ingestion log)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  integration_id uuid REFERENCES public.integrations(id) ON DELETE SET NULL,
  provider text NOT NULL CHECK (provider IN ('email_resend', 'email_postmark', 'whatsapp_meta')),
  idempotency_key text NOT NULL,
  signature_status text NOT NULL CHECK (signature_status IN ('verified', 'rejected')),
  processing_status text NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'processed', 'failed', 'duplicate')),
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider, idempotency_key)
);

-- 22. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('request_new', 'assigned', 'conflict_detected', 'comment_mention', 'reply_received', 'member_joined')),
  title text NOT NULL,
  body text,
  link_path text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Performance indexes for tenant-isolated queries
CREATE INDEX IF NOT EXISTS org_members_user_idx ON public.organization_members (user_id);
CREATE INDEX IF NOT EXISTS clients_org_email_idx ON public.clients (organization_id, lower(email));
CREATE INDEX IF NOT EXISTS requests_org_status_created_idx ON public.requests (organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS messages_request_received_idx ON public.messages (request_id, received_at ASC);
CREATE INDEX IF NOT EXISTS findings_analysis_status_idx ON public.findings (analysis_id, status);
CREATE INDEX IF NOT EXISTS evidence_finding_idx ON public.evidence (finding_id);
CREATE INDEX IF NOT EXISTS evidence_message_idx ON public.evidence (message_id);
CREATE INDEX IF NOT EXISTS questions_analysis_priority_idx ON public.client_questions (analysis_id, priority ASC);
CREATE INDEX IF NOT EXISTS conflicts_analysis_resolution_idx ON public.conflicts (analysis_id, resolution);
CREATE INDEX IF NOT EXISTS comments_request_created_idx ON public.internal_comments (request_id, created_at ASC);
CREATE INDEX IF NOT EXISTS activity_org_created_idx ON public.activity_logs (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_recipient_unread_idx ON public.notifications (organization_id, recipient_user_id, read_at) WHERE read_at IS NULL;
