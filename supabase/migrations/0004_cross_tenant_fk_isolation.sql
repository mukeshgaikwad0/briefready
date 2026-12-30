-- BriefReady Multi-Tenant Hardening: Composite Cross-Tenant Foreign Keys
-- & Organization Bootstrap Function
-- Closes the IDOR vector where a record with organization_id = Agency A
-- could reference a parent row (client, request, message, analysis) owned by Agency B.

-- 1. Add composite UNIQUE (organization_id, id) anchors on parent tables
ALTER TABLE public.clients
  ADD CONSTRAINT clients_org_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.requests
  ADD CONSTRAINT requests_org_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.messages
  ADD CONSTRAINT messages_org_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.analyses
  ADD CONSTRAINT analyses_org_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.findings
  ADD CONSTRAINT findings_org_id_id_key UNIQUE (organization_id, id);

ALTER TABLE public.projects
  ADD CONSTRAINT projects_org_id_id_key UNIQUE (organization_id, id);

-- 2. Enforce tenant-scoped composite foreign keys on child tables
ALTER TABLE public.requests
  DROP CONSTRAINT IF EXISTS requests_client_id_fkey,
  ADD CONSTRAINT requests_client_same_org_fk
    FOREIGN KEY (organization_id, client_id)
    REFERENCES public.clients (organization_id, id)
    ON DELETE SET NULL (client_id);

ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_request_id_fkey,
  ADD CONSTRAINT messages_request_same_org_fk
    FOREIGN KEY (organization_id, request_id)
    REFERENCES public.requests (organization_id, id)
    ON DELETE CASCADE;

ALTER TABLE public.request_assignments
  DROP CONSTRAINT IF EXISTS request_assignments_request_id_fkey,
  ADD CONSTRAINT assignments_request_same_org_fk
    FOREIGN KEY (organization_id, request_id)
    REFERENCES public.requests (organization_id, id)
    ON DELETE CASCADE;

-- Ensure assigned user is actually a member of the SAME organization!
ALTER TABLE public.request_assignments
  ADD CONSTRAINT assignments_member_same_org_fk
    FOREIGN KEY (organization_id, assignee_user_id)
    REFERENCES public.organization_members (organization_id, user_id)
    ON DELETE CASCADE;

ALTER TABLE public.analyses
  DROP CONSTRAINT IF EXISTS analyses_request_id_fkey,
  ADD CONSTRAINT analyses_request_same_org_fk
    FOREIGN KEY (organization_id, request_id)
    REFERENCES public.requests (organization_id, id)
    ON DELETE CASCADE;

ALTER TABLE public.findings
  DROP CONSTRAINT IF EXISTS findings_analysis_id_fkey,
  ADD CONSTRAINT findings_analysis_same_org_fk
    FOREIGN KEY (organization_id, analysis_id)
    REFERENCES public.analyses (organization_id, id)
    ON DELETE CASCADE;

ALTER TABLE public.evidence
  DROP CONSTRAINT IF EXISTS evidence_finding_id_fkey,
  DROP CONSTRAINT IF EXISTS evidence_message_id_fkey,
  ADD CONSTRAINT evidence_finding_same_org_fk
    FOREIGN KEY (organization_id, finding_id)
    REFERENCES public.findings (organization_id, id)
    ON DELETE CASCADE,
  ADD CONSTRAINT evidence_message_same_org_fk
    FOREIGN KEY (organization_id, message_id)
    REFERENCES public.messages (organization_id, id)
    ON DELETE CASCADE;

ALTER TABLE public.internal_comments
  DROP CONSTRAINT IF EXISTS internal_comments_request_id_fkey,
  ADD CONSTRAINT comments_request_same_org_fk
    FOREIGN KEY (organization_id, request_id)
    REFERENCES public.requests (organization_id, id)
    ON DELETE CASCADE;

ALTER TABLE public.project_briefs
  DROP CONSTRAINT IF EXISTS project_briefs_project_id_fkey,
  ADD CONSTRAINT briefs_project_same_org_fk
    FOREIGN KEY (organization_id, project_id)
    REFERENCES public.projects (organization_id, id)
    ON DELETE CASCADE;

-- 3. Atomic organization bootstrap RPC (creates org + owner membership + default source + activity log)
-- Prevents orphan organizations or unauthorized self-insertion into organization_members.
CREATE OR REPLACE FUNCTION public.create_organization_with_owner(
  p_name text,
  p_slug text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_org_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to create an organization.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.organizations (name, slug)
  VALUES (trim(p_name), lower(trim(p_slug)))
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (v_org_id, v_user_id, 'owner');

  INSERT INTO public.request_sources (organization_id, type, label, is_active)
  VALUES (v_org_id, 'manual', 'Manual Paste', true);

  UPDATE public.profiles
  SET default_org_id = COALESCE(default_org_id, v_org_id)
  WHERE id = v_user_id;

  INSERT INTO public.activity_logs (organization_id, actor_user_id, entity_type, entity_id, action, diff_payload)
  VALUES (
    v_org_id,
    v_user_id,
    'organization',
    v_org_id,
    'organization.created',
    jsonb_build_object('name', trim(p_name), 'slug', lower(trim(p_slug)))
  );

  RETURN v_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_organization_with_owner(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_organization_with_owner(text, text) TO authenticated;
