-- Headline applicant counts for the admin dashboard in one aggregate query,
-- so the stat cards are correct immediately instead of after the full list
-- has streamed into the browser. SECURITY INVOKER: RLS on applicants decides
-- what the caller may count (admin/HR see everything, anyone else sees 0).
CREATE OR REPLACE FUNCTION public.applicant_dashboard_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total', count(*),
    'new', count(*) FILTER (WHERE status = 'new'),
    'interview', count(*) FILTER (WHERE status IN ('phone_interview', 'in_person_interview')),
    'hired', count(*) FILTER (WHERE status = 'hired')
  )
  FROM public.applicants
  WHERE NOT coalesce(is_archived, false)
$$;

REVOKE ALL ON FUNCTION public.applicant_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.applicant_dashboard_stats() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
