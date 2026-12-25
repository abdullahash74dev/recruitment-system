-- Security fixes, phase 1 (action plan S-001, S-002, S-004, S-005, S-007,
-- S-019, S-020). Every statement is idempotent and tolerates objects that
-- are missing in production (see CLAUDE.md: migration history has gaps).

-- ---------------------------------------------------------------------------
-- S-001: internal functions are callable only with the service role
-- ---------------------------------------------------------------------------
-- All of these are invoked exclusively by edge functions through the
-- service-role client or by SECURITY DEFINER functions/triggers (which run
-- as the owner). On Supabase, REVOKE ... FROM PUBLIC alone leaves the direct
-- grants to anon/authenticated in place, so revoke those explicitly.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'restore_from_backup', 'get_backup_table_names', 'get_db_size', 'get_storage_usage',
        'get_table_sizes', 'client_portal_facet_counts', 'check_rate_limit'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- S-002: credit consumption happens inside the database in one statement
-- ---------------------------------------------------------------------------
-- Returns the new balance, or NULL when the organization does not have
-- enough credits. Concurrent callers each pay their own credit; nobody
-- writes back a balance they read earlier.
CREATE OR REPLACE FUNCTION public.consume_client_credit(_org_id uuid, _amount integer DEFAULT 1)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.client_organizations
  SET credits_remaining = credits_remaining - _amount
  WHERE id = _org_id
    AND _amount > 0
    AND credits_remaining >= _amount
  RETURNING credits_remaining
$$;

REVOKE ALL ON FUNCTION public.consume_client_credit(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_client_credit(uuid, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- S-004: only the employee's own consent link can confirm a talent listing
-- ---------------------------------------------------------------------------
-- The releasing company keeps full control of drafts and can withdraw at any
-- time, but status/consent fields only change through the consent edge
-- functions (service role) or an admin. Employee identity is frozen once the
-- consent link has been sent, so a confirmed listing can't be re-pointed at
-- someone else.
CREATE OR REPLACE FUNCTION public.guard_talent_exchange_listing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' OR public.has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'draft';
    NEW.consent_status := 'pending';
    NEW.consent_token := NULL;
    NEW.consent_token_expires_at := NULL;
    NEW.consent_confirmed_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.consent_status IS DISTINCT FROM OLD.consent_status
     OR NEW.consent_token IS DISTINCT FROM OLD.consent_token
     OR NEW.consent_token_expires_at IS DISTINCT FROM OLD.consent_token_expires_at
     OR NEW.consent_confirmed_at IS DISTINCT FROM OLD.consent_confirmed_at
     OR NEW.client_organization_id IS DISTINCT FROM OLD.client_organization_id THEN
    RAISE EXCEPTION 'CONSENT_FIELDS_LOCKED: consent can only change through the employee''s own link';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'withdrawn' THEN
    RAISE EXCEPTION 'STATUS_LOCKED: a company can only withdraw its listing';
  END IF;

  IF OLD.status <> 'draft'
     AND (NEW.employee_full_name, NEW.employee_contact_email, NEW.employee_contact_phone)
         IS DISTINCT FROM (OLD.employee_full_name, OLD.employee_contact_email, OLD.employee_contact_phone) THEN
    RAISE EXCEPTION 'IDENTITY_LOCKED: employee details cannot change after the consent link is sent';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_talent_exchange_listing() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.talent_exchange_listings') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_guard_talent_exchange_consent ON public.talent_exchange_listings;
    CREATE TRIGGER trg_guard_talent_exchange_consent
      BEFORE INSERT OR UPDATE ON public.talent_exchange_listings
      FOR EACH ROW EXECUTE FUNCTION public.guard_talent_exchange_listing();

    -- The consent token is the employee's credential; the releasing company
    -- must not be able to read it and confirm on the employee's behalf.
    REVOKE SELECT ON public.talent_exchange_listings FROM anon, authenticated;
    GRANT SELECT (
      id, client_organization_id, employee_full_name, employee_contact_email, employee_contact_phone,
      position_title, job_level, current_salary, current_work_location, release_reason_category,
      release_reason_note, status, consent_status, consent_token_expires_at, consent_confirmed_at,
      created_by, created_at, updated_at
    ) ON public.talent_exchange_listings TO authenticated;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- S-005: the anonymized browse view is for client organizations only
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.talent_exchange_listings') IS NOT NULL
     AND to_regclass('public.talent_exchange_reveals') IS NOT NULL THEN
    CREATE OR REPLACE VIEW public.talent_exchange_browse AS
    SELECT
      l.id,
      l.position_title,
      l.job_level,
      l.current_salary,
      l.current_work_location,
      l.release_reason_category,
      l.release_reason_note,
      l.created_at,
      EXISTS (
        SELECT 1 FROM public.talent_exchange_reveals r
        WHERE r.listing_id = l.id AND r.client_organization_id = (SELECT get_my_client_organization_id())
      ) AS is_revealed_by_me
    FROM public.talent_exchange_listings l
    WHERE l.status = 'active'
      AND l.consent_status = 'confirmed'
      AND (SELECT get_my_client_organization_id()) IS NOT NULL;

    REVOKE ALL ON public.talent_exchange_browse FROM PUBLIC, anon;
    GRANT SELECT ON public.talent_exchange_browse TO authenticated;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- S-007: requesters can't approve or issue their own HR forms
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_hr_form_submission_requester()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'service_role' OR public.has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN NEW;
  END IF;

  IF NEW.status NOT IN ('draft', 'submitted', 'cancelled') THEN
    RAISE EXCEPTION 'STATUS_LOCKED: only an approver can approve, reject or issue a form';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.decided_by := NULL;
    NEW.decided_by_email := NULL;
    NEW.decided_at := NULL;
    NEW.issued_at := NULL;
    NEW.issued_by := NULL;
  ELSE
    NEW.decided_by := OLD.decided_by;
    NEW.decided_by_email := OLD.decided_by_email;
    NEW.decided_at := OLD.decided_at;
    NEW.issued_at := OLD.issued_at;
    NEW.issued_by := OLD.issued_by;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_hr_form_submission_requester() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.hr_form_submissions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_guard_hr_form_submission_requester ON public.hr_form_submissions;
    CREATE TRIGGER trg_guard_hr_form_submission_requester
      BEFORE INSERT OR UPDATE ON public.hr_form_submissions
      FOR EACH ROW EXECUTE FUNCTION public.guard_hr_form_submission_requester();
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- S-019: the public status lookup is rate limited like the other lookups
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.track_application_status(
  _email text,
  _phone text
) RETURNS TABLE (
  id uuid,
  desired_position text,
  status public.applicant_status,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ip text := public.request_client_ip();
  v_max integer := CASE WHEN v_ip = 'unknown' THEN 5000 ELSE 40 END;
BEGIN
  IF NOT public.check_rate_limit('track:' || v_ip, v_max, 3600) THEN
    RAISE EXCEPTION 'Too many requests. Please wait a while before trying again.';
  END IF;

  RETURN QUERY
  SELECT a.id, a.desired_position, a.status, a.created_at, a.updated_at
  FROM public.applicants a
  WHERE a.email IS NOT NULL AND trim(a.email) <> ''
    AND a.phone IS NOT NULL AND trim(a.phone) <> ''
    AND lower(trim(a.email)) = lower(trim(_email))
    AND regexp_replace(a.phone, '\D', '', 'g') = regexp_replace(coalesce(_phone, ''), '\D', '', 'g')
    AND trim(coalesce(_email, '')) <> ''
    AND regexp_replace(coalesce(_phone, ''), '\D', '', 'g') <> ''
  ORDER BY a.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.track_application_status(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_application_status(text, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- S-020: users can't reactivate (or deactivate) themselves
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_is_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND auth.role() <> 'service_role'
     AND NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    NEW.is_active := OLD.is_active;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_profile_is_active() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_profile_is_active ON public.profiles;
CREATE TRIGGER trg_guard_profile_is_active
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_is_active();

-- ---------------------------------------------------------------------------
-- Code-audit grid: mark what this migration fixes
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.security_code_audit_items') IS NOT NULL THEN
    UPDATE public.security_code_audit_items
    SET status = 'fixed', updated_at = now()
    WHERE check_number IN (8, 10, 12, 14, 19, 25, 26, 34, 35, 36, 39) AND status IN ('fail', 'unverified');
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
