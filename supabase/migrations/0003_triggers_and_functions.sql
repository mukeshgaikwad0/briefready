-- BriefReady Integrity Triggers & Lifecycle Functions

-- 1. Automatic updated_at timestamp maintenance
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'organizations', 'clients', 'public_request_forms',
    'requests', 'findings', 'conflicts', 'client_questions',
    'projects', 'project_briefs', 'internal_comments', 'integrations'
  ]
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;
       CREATE TRIGGER trg_%I_updated_at
       BEFORE UPDATE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();',
      tbl, tbl, tbl, tbl
    );
  END LOOP;
END $$;

-- 2. Auto-create profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 3. Immutable original inbound client messages (hard DB guarantee)
CREATE OR REPLACE FUNCTION public.prevent_inbound_message_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.direction = 'inbound' THEN
    RAISE EXCEPTION 'Inbound client messages are immutable and cannot be modified or deleted.';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_immutable ON public.messages;
CREATE TRIGGER trg_messages_immutable
  BEFORE UPDATE OR DELETE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.prevent_inbound_message_mutation();

-- 4. Prevent removing or demoting the last owner of an organization
CREATE OR REPLACE FUNCTION public.prevent_last_owner_removal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  remaining_owners int;
BEGIN
  IF OLD.role = 'owner' AND (TG_OP = 'DELETE' OR NEW.role <> 'owner') THEN
    SELECT count(*) INTO remaining_owners
    FROM public.organization_members
    WHERE organization_id = OLD.organization_id
      AND role = 'owner'
      AND id <> OLD.id;

    IF remaining_owners = 0 THEN
      RAISE EXCEPTION 'Cannot remove or demote the last owner of an organization.';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_members_keep_owner ON public.organization_members;
CREATE TRIGGER trg_members_keep_owner
  BEFORE UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.prevent_last_owner_removal();

-- 5. Evidence guardrail: block marking a finding "confirmed" on UPDATE without verified evidence
CREATE OR REPLACE FUNCTION public.enforce_finding_evidence_on_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'confirmed' AND NOT EXISTS (
    SELECT 1 FROM public.evidence WHERE finding_id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Cannot mark finding as Confirmed without at least one verified verbatim evidence quote.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_findings_evidence_guard ON public.findings;
CREATE TRIGGER trg_findings_evidence_guard
  BEFORE UPDATE OF status ON public.findings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_finding_evidence_on_update();
