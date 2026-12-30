-- BriefReady Multi-Tenant Row Level Security (RLS) Policies
-- Guarantees strict organization-level data isolation across all 22 tables.

-- Helper functions (SECURITY DEFINER prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = p_org_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = p_org_id
      AND user_id = auth.uid()
      AND role = ANY(p_roles)
  );
$$;

-- Enable RLS on ALL 22 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_request_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles: users read coworkers in shared orgs and update only themselves
CREATE POLICY "profiles_select_self_or_org_peer" ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.organization_members m1
      JOIN public.organization_members m2 ON m1.organization_id = m2.organization_id
      WHERE m1.user_id = auth.uid() AND m2.user_id = profiles.id
    )
  );
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Organizations
CREATE POLICY "orgs_select_member" ON public.organizations
  FOR SELECT USING (public.is_org_member(id));
CREATE POLICY "orgs_update_admin" ON public.organizations
  FOR UPDATE USING (public.has_org_role(id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(id, ARRAY['owner', 'admin']));
CREATE POLICY "orgs_delete_owner" ON public.organizations
  FOR DELETE USING (public.has_org_role(id, ARRAY['owner']));

-- Organization members
CREATE POLICY "members_select_org" ON public.organization_members
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "members_write_admin" ON public.organization_members
  FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));
CREATE POLICY "members_update_admin" ON public.organization_members
  FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));
CREATE POLICY "members_delete_admin" ON public.organization_members
  FOR DELETE USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- Invitations (admin+ only)
CREATE POLICY "invitations_select_admin" ON public.invitations
  FOR SELECT USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']));
CREATE POLICY "invitations_manage_admin" ON public.invitations
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- Standard org-scoped read / member-write helper pattern
CREATE POLICY "clients_select" ON public.clients FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "clients_write" ON public.clients FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "clients_update" ON public.clients FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "clients_delete" ON public.clients FOR DELETE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']));

CREATE POLICY "sources_select" ON public.request_sources FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "sources_manage" ON public.request_sources FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner','admin'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']));

CREATE POLICY "forms_select_member" ON public.public_request_forms FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "forms_manage_admin" ON public.public_request_forms FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner','admin'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin']));

CREATE POLICY "requests_select" ON public.requests FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "requests_insert" ON public.requests FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "requests_update" ON public.requests FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "requests_delete" ON public.requests FOR DELETE USING (public.has_org_role(organization_id, ARRAY['owner','admin']));

-- Messages: append-only for authenticated users (NO UPDATE/DELETE policy)
CREATE POLICY "messages_select" ON public.messages FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "messages_insert" ON public.messages FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

-- Assignments (manager+)
CREATE POLICY "assignments_select" ON public.request_assignments FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "assignments_manage" ON public.request_assignments FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']));

-- Analyses (append-only versions)
CREATE POLICY "analyses_select" ON public.analyses FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "analyses_insert" ON public.analyses FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

-- Findings
CREATE POLICY "findings_select" ON public.findings FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "findings_insert" ON public.findings FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "findings_update" ON public.findings FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "findings_delete" ON public.findings FOR DELETE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

-- Evidence
CREATE POLICY "evidence_select" ON public.evidence FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "evidence_insert" ON public.evidence FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "evidence_delete" ON public.evidence FOR DELETE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager']));

-- Conflicts
CREATE POLICY "conflicts_select" ON public.conflicts FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "conflicts_insert" ON public.conflicts FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "conflicts_update" ON public.conflicts FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

-- Client Questions
CREATE POLICY "questions_select" ON public.client_questions FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "questions_write" ON public.client_questions FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "questions_update" ON public.client_questions FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

-- Projects & Project Briefs
CREATE POLICY "projects_select" ON public.projects FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "projects_write" ON public.projects FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager']));
CREATE POLICY "projects_update" ON public.projects FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member'])) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

CREATE POLICY "briefs_select" ON public.project_briefs FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "briefs_write" ON public.project_briefs FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "briefs_update" ON public.project_briefs FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']) AND is_locked = false) WITH CHECK (public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));

-- Internal comments
CREATE POLICY "comments_select" ON public.internal_comments FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "comments_insert" ON public.internal_comments FOR INSERT WITH CHECK (author_user_id = auth.uid() AND public.has_org_role(organization_id, ARRAY['owner','admin','manager','member']));
CREATE POLICY "comments_update_author" ON public.internal_comments FOR UPDATE USING (author_user_id = auth.uid()) WITH CHECK (author_user_id = auth.uid());
CREATE POLICY "comments_delete_author_or_admin" ON public.internal_comments FOR DELETE USING (author_user_id = auth.uid() OR public.has_org_role(organization_id, ARRAY['owner','admin']));

-- Activity logs (append-only audit trail)
CREATE POLICY "activity_select" ON public.activity_logs FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "activity_insert" ON public.activity_logs FOR INSERT WITH CHECK (public.is_org_member(organization_id));

-- Integrations (admin+ read/write; encrypted_credentials never selected in public views)
CREATE POLICY "integrations_admin_only" ON public.integrations
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- Webhook events (admin read-only; inserts happen strictly via server service-role)
CREATE POLICY "webhooks_select_admin" ON public.webhook_events
  FOR SELECT USING (organization_id IS NOT NULL AND public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- Notifications (strictly recipient-scoped)
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT USING (recipient_user_id = auth.uid() AND public.is_org_member(organization_id));
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE USING (recipient_user_id = auth.uid()) WITH CHECK (recipient_user_id = auth.uid());
