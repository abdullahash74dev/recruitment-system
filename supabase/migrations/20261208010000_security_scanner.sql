-- Built-in security scanner.
--
-- A database-side check function (security_scan_db_checks) inspects the
-- LIVE state that a code review cannot see: RLS coverage, permissive
-- policies, SECURITY DEFINER functions reachable by anon/authenticated,
-- views that bypass RLS, public buckets, admin hygiene, cron health,
-- backups, failed-login spikes, retention. The security-scanner edge
-- function adds external probes (reading sensitive tables with the public
-- anon key, auth settings, HTTP security headers, function secrets), stores
-- results, alerts admins, and applies fixes.
--
-- One-click fixes never execute stored SQL: apply_security_fix() dispatches
-- on a fixed whitelist of check ids and re-validates the target object at
-- apply time, and every applied fix records how to undo it.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.security_scan_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  scheduled_enabled boolean NOT NULL DEFAULT true,
  interval_hours integer NOT NULL DEFAULT 24 CHECK (interval_hours BETWEEN 1 AND 720),
  alert_min_severity text NOT NULL DEFAULT 'high' CHECK (alert_min_severity IN ('critical', 'high', 'medium', 'low')),
  email_alerts boolean NOT NULL DEFAULT true,
  webhook_alerts boolean NOT NULL DEFAULT true,
  auto_fix_enabled boolean NOT NULL DEFAULT false,
  site_url text,
  last_scheduled_run_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
INSERT INTO public.security_scan_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.security_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  triggered_by text NOT NULL DEFAULT 'manual' CHECK (triggered_by IN ('manual', 'schedule')),
  triggered_by_user uuid,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  score integer,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_findings integer NOT NULL DEFAULT 0,
  auto_fixed integer NOT NULL DEFAULT 0,
  error_message text
);
CREATE INDEX IF NOT EXISTS idx_security_scans_started ON public.security_scans (started_at DESC);

CREATE TABLE IF NOT EXISTS public.security_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES public.security_scans(id) ON DELETE CASCADE,
  fingerprint text NOT NULL,
  check_id text NOT NULL,
  check_number integer,
  category text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
  object_ref text,
  title_ar text NOT NULL,
  title_en text,
  detail_ar text,
  impact_ar text,
  fix_kind text NOT NULL DEFAULT 'manual' CHECK (fix_kind IN ('auto', 'manual', 'none')),
  fix_sql text,
  fix_steps_ar text,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_new boolean NOT NULL DEFAULT false,
  acknowledged boolean NOT NULL DEFAULT false,
  fixed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_security_findings_scan ON public.security_findings (scan_id, severity);
CREATE INDEX IF NOT EXISTS idx_security_findings_fingerprint ON public.security_findings (fingerprint);

-- "This is intentional" decisions survive across scans.
CREATE TABLE IF NOT EXISTS public.security_finding_acks (
  fingerprint text PRIMARY KEY,
  note text,
  acknowledged_by uuid,
  acknowledged_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.security_fix_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id uuid REFERENCES public.security_findings(id) ON DELETE SET NULL,
  fingerprint text NOT NULL,
  check_id text NOT NULL,
  object_ref text,
  title_ar text,
  applied_sql text NOT NULL,
  revert_sql text,
  applied_by uuid,
  applied_via text NOT NULL DEFAULT 'manual' CHECK (applied_via IN ('manual', 'auto')),
  applied_at timestamptz NOT NULL DEFAULT now(),
  reverted_at timestamptz,
  reverted_by uuid
);
CREATE INDEX IF NOT EXISTS idx_security_fix_log_applied ON public.security_fix_log (applied_at DESC);

-- Objects that are public on purpose. Seeded with what the app needs; an
-- admin can add more from the scanner UI ("mark as intentional" for
-- function/table/view/bucket findings).
CREATE TABLE IF NOT EXISTS public.security_scan_allowlist (
  kind text NOT NULL CHECK (kind IN ('function', 'public_table', 'view', 'bucket')),
  name text NOT NULL,
  reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, name)
);

INSERT INTO public.security_scan_allowlist (kind, name, reason) VALUES
  ('function', 'am_i_primary_admin', 'Called by the admin UI'),
  ('function', 'find_duplicate_applicant', 'Public apply form (rate limited)'),
  ('function', 'update_existing_application', 'Public apply form (rate limited)'),
  ('function', 'track_application_status', 'Public status tracking page'),
  ('function', 'get_executive_recruitment', 'Token-gated executive share page'),
  ('function', 'restore_deleted_item', 'Admin trash bin; checks admin role internally'),
  ('function', 'has_role', 'Used by RLS policies'),
  ('function', 'is_admin_or_hr', 'Used by RLS policies'),
  ('function', 'has_permission', 'Used by RLS policies'),
  ('function', 'get_my_client_organization_id', 'Used by RLS policies'),
  ('function', 'has_hr_form_fill_grant', 'Used by RLS policies'),
  ('function', 'session_meets_admin_2fa', 'Read-only check of the caller''s own session'),
  ('public_table', 'site_settings', 'Branding shown to every visitor'),
  ('public_table', 'site_content', 'Public site text'),
  ('public_table', 'dropdown_options', 'Apply form options'),
  ('public_table', 'form_field_config', 'Apply form configuration'),
  ('public_table', 'job_categories', 'Public job listing'),
  ('public_table', 'job_title_categories', 'Public job listing'),
  ('public_table', 'rejection_reasons', 'Reference list'),
  ('public_table', 'job_postings', 'Public job listing'),
  ('public_table', 'custom_questions', 'Apply form questions'),
  ('bucket', 'project-logos', 'Public logos'),
  ('bucket', 'site-assets', 'Public site images'),
  ('bucket', 'ad-assets', 'Public job advertisement images')
ON CONFLICT (kind, name) DO NOTHING;

-- Results of the most recent full code audit (things only a code review
-- can see), shown next to the live checks in the 25-check grid. Admins mark
-- items fixed from the UI; a new code audit replaces them.
CREATE TABLE IF NOT EXISTS public.security_code_audit_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  check_number integer NOT NULL CHECK (check_number BETWEEN 1 AND 40),
  status text NOT NULL CHECK (status IN ('pass', 'fail', 'na', 'unverified', 'fixed')),
  severity text CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  title_ar text NOT NULL,
  location text,
  impact_ar text,
  fix_ar text,
  audited_at date NOT NULL DEFAULT current_date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
CREATE INDEX IF NOT EXISTS idx_security_code_audit_check ON public.security_code_audit_items (check_number);

-- ---------------------------------------------------------------------------
-- RLS: admin only. Scan results are written by the edge function with the
-- service role; admins may change settings, acks, allowlist and code-audit
-- statuses directly.
-- ---------------------------------------------------------------------------
ALTER TABLE public.security_scan_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_finding_acks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_fix_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_scan_allowlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_code_audit_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin read security_scan_settings" ON public.security_scan_settings;
CREATE POLICY "Admin read security_scan_settings" ON public.security_scan_settings
  FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));
DROP POLICY IF EXISTS "Admin update security_scan_settings" ON public.security_scan_settings;
CREATE POLICY "Admin update security_scan_settings" ON public.security_scan_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Admin read security_scans" ON public.security_scans;
CREATE POLICY "Admin read security_scans" ON public.security_scans
  FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Admin read security_findings" ON public.security_findings;
CREATE POLICY "Admin read security_findings" ON public.security_findings
  FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Admin manage security_finding_acks" ON public.security_finding_acks;
CREATE POLICY "Admin manage security_finding_acks" ON public.security_finding_acks
  FOR ALL TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Admin read security_fix_log" ON public.security_fix_log;
CREATE POLICY "Admin read security_fix_log" ON public.security_fix_log
  FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Admin manage security_scan_allowlist" ON public.security_scan_allowlist;
CREATE POLICY "Admin manage security_scan_allowlist" ON public.security_scan_allowlist
  FOR ALL TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

DROP POLICY IF EXISTS "Admin read security_code_audit_items" ON public.security_code_audit_items;
CREATE POLICY "Admin read security_code_audit_items" ON public.security_code_audit_items
  FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));
DROP POLICY IF EXISTS "Admin update security_code_audit_items" ON public.security_code_audit_items;
CREATE POLICY "Admin update security_code_audit_items" ON public.security_code_audit_items
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

-- ---------------------------------------------------------------------------
-- Finding builder
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.security_finding_json(
  _check_id text, _check_number integer, _category text, _severity text, _object_ref text,
  _title_ar text, _title_en text, _detail_ar text, _impact_ar text,
  _fix_kind text, _fix_sql text, _fix_steps_ar text, _evidence jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'check_id', _check_id, 'check_number', _check_number, 'category', _category,
    'severity', _severity, 'object_ref', _object_ref,
    'fingerprint', _check_id || ':' || coalesce(_object_ref, ''),
    'title_ar', _title_ar, 'title_en', _title_en, 'detail_ar', _detail_ar, 'impact_ar', _impact_ar,
    'fix_kind', _fix_kind, 'fix_sql', _fix_sql, 'fix_steps_ar', _fix_steps_ar,
    'evidence', coalesce(_evidence, '{}'::jsonb)
  )
$$;

-- Everything in the schema that calls functions as the *querying* role:
-- RLS policies, column defaults and CHECK constraints. A function named
-- here must stay executable by anon/authenticated.
CREATE OR REPLACE FUNCTION public.security_function_references()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT coalesce((SELECT string_agg(coalesce(qual, '') || ' ' || coalesce(with_check, ''), ' ') FROM pg_policies), '')
    || ' ' || coalesce((
      SELECT string_agg(pg_get_expr(d.adbin, d.adrelid), ' ')
      FROM pg_attrdef d JOIN pg_class c ON c.oid = d.adrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'), '')
    || ' ' || coalesce((
      SELECT string_agg(pg_get_constraintdef(k.oid), ' ')
      FROM pg_constraint k JOIN pg_namespace n ON n.oid = k.connamespace
      WHERE n.nspname = 'public' AND k.contype = 'c'), '')
$$;

-- ---------------------------------------------------------------------------
-- Database checks
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.security_scan_db_checks()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  findings jsonb := '[]'::jsonb;
  r record;
  v_count bigint;
  v_text text;
  v_bool boolean;
  v_ts timestamptz;
  allowed_fns text[];
  allowed_tables text[];
  allowed_views text[];
  allowed_buckets text[];
  policy_text text;
BEGIN
  SELECT coalesce(array_agg(name) FILTER (WHERE kind = 'function'), '{}'),
         coalesce(array_agg(name) FILTER (WHERE kind = 'public_table'), '{}'),
         coalesce(array_agg(name) FILTER (WHERE kind = 'view'), '{}'),
         coalesce(array_agg(name) FILTER (WHERE kind = 'bucket'), '{}')
    INTO allowed_fns, allowed_tables, allowed_views, allowed_buckets
  FROM public.security_scan_allowlist;

  policy_text := public.security_function_references();

  -- 1. Tables without RLS (check 10)
  FOR r IN
    SELECT c.relname, has_table_privilege('anon', c.oid, 'SELECT') AS anon_select
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
  LOOP
    findings := findings || public.security_finding_json(
      'rls_disabled', 10, 'database',
      CASE WHEN r.anon_select THEN 'critical' ELSE 'high' END,
      r.relname,
      'جدول بدون حماية RLS: ' || r.relname,
      'Table without RLS: ' || r.relname,
      'قواعد الوصول على مستوى الصفوف (RLS) غير مفعّلة على هذا الجدول، فأي صلاحية عامة عليه تكشف كل صفوفه.',
      CASE WHEN r.anon_select
        THEN 'أي زائر بدون تسجيل دخول يقدر يقرأ كل بيانات هذا الجدول باستخدام المفتاح العام الموجود في الموقع.'
        ELSE 'أي مستخدم مسجّل يقدر يقرأ أو يعدّل كل بيانات هذا الجدول.' END,
      'manual',
      format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.relname),
      'تفعيل RLS يمنع الوصول للجدول من الواجهة حتى تُضاف سياسات تسمح بالمطلوب. تأكد أولاً هل الموقع يقرأ هذا الجدول مباشرة.',
      jsonb_build_object('anon_select', r.anon_select)
    );
  END LOOP;

  -- 2. Policies that allow everything (check 10)
  FOR r IN
    SELECT p.tablename, p.policyname, p.cmd, p.roles::text[] AS roles, p.qual, p.with_check
    FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND (coalesce(p.qual, '') = 'true' OR coalesce(p.with_check, '') = 'true')
      AND NOT (p.tablename = ANY (allowed_tables) AND p.cmd = 'SELECT')
      AND NOT (p.roles::text[] <@ ARRAY['service_role'])
  LOOP
    findings := findings || public.security_finding_json(
      'permissive_policy', 10, 'database',
      CASE
        WHEN r.cmd <> 'SELECT' AND (r.roles && ARRAY['anon', 'public']) THEN 'high'
        WHEN r.cmd <> 'SELECT' THEN 'medium'
        WHEN r.roles && ARRAY['anon', 'public'] THEN 'medium'
        ELSE 'low' END,
      r.tablename || '/' || r.policyname,
      'سياسة مفتوحة بالكامل على جدول ' || r.tablename,
      'Fully permissive policy on ' || r.tablename,
      format('السياسة "%s" (%s) لفئة %s شرطها true، يعني بدون أي قيد.', r.policyname, r.cmd, array_to_string(r.roles, ', ')),
      CASE WHEN r.cmd = 'SELECT'
        THEN 'كل من تشمله هذه السياسة يقدر يقرأ كل صفوف الجدول.'
        ELSE 'كل من تشمله هذه السياسة يقدر يضيف أو يعدّل أو يحذف صفوفاً في الجدول بدون قيود.' END,
      'manual',
      format('DROP POLICY %I ON public.%I;  -- ثم أنشئ سياسة مقيّدة بالصلاحية المطلوبة', r.policyname, r.tablename),
      'إذا كان الجدول عاماً عن قصد (مثل إعدادات الموقع) اضغط "مقصود". غير ذلك استبدل السياسة بأخرى مقيّدة بالدور أو بالمالك.',
      jsonb_build_object('cmd', r.cmd, 'roles', r.roles)
    );
  END LOOP;

  -- 3. SECURITY DEFINER functions reachable from the browser (checks 8, 10)
  FOR r IN
    SELECT p.oid, p.proname, p.oid::regprocedure::text AS signature,
           has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.prorettype <> 'trigger'::regtype
      AND p.prokind = 'f'
      AND NOT (p.proname = ANY (allowed_fns))
      AND p.proname NOT LIKE 'security\_%'
      AND position(p.proname || '(' IN policy_text) = 0
      AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
  LOOP
    findings := findings || public.security_finding_json(
      'definer_function_exposed', 26, 'database',
      CASE WHEN r.anon_exec THEN 'high' ELSE 'medium' END,
      r.signature,
      'دالة بصلاحيات مرتفعة متاحة من المتصفح: ' || r.proname,
      'Privileged function callable from the browser: ' || r.proname,
      'الدالة تعمل بصلاحيات مالك قاعدة البيانات (SECURITY DEFINER) ويقدر يستدعيها '
        || CASE WHEN r.anon_exec THEN 'أي زائر' ELSE 'أي مستخدم مسجّل' END
        || '، والموقع نفسه لا يستدعيها من المتصفح.',
      'شخص يستدعي الدالة مباشرة بالمفتاح العام ويتجاوز فحوصات الصلاحيات، وقد يقرأ أو يغيّر بيانات حسب ما تفعله الدالة.',
      'auto',
      format('REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC, anon, authenticated;', r.signature),
      'الإصلاح يسحب صلاحية الاستدعاء من المتصفح فقط؛ الدوال الخلفية تستخدم مفتاح الخدمة فتستمر بالعمل. يمكن التراجع من سجل الإصلاحات.',
      jsonb_build_object('anon', r.anon_exec, 'authenticated', r.auth_exec)
    );
  END LOOP;

  -- 4. SECURITY DEFINER functions without a pinned search_path (check 15)
  FOR r IN
    SELECT p.proname, p.oid::regprocedure::text AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) cfg WHERE cfg LIKE 'search_path=%')
  LOOP
    findings := findings || public.security_finding_json(
      'definer_no_search_path', 15, 'database', 'medium', r.signature,
      'دالة بصلاحيات مرتفعة بدون مسار بحث ثابت: ' || r.proname,
      'SECURITY DEFINER function without fixed search_path: ' || r.proname,
      'الدالة لا تحدد search_path، فيمكن نظرياً خداعها لاستدعاء كائنات بنفس الاسم من مخطط آخر.',
      'مستخدم ينشئ دالة أو جدولاً بنفس الاسم فتنفّذه الدالة بصلاحيات المالك.',
      'manual',
      format('ALTER FUNCTION public.%s SET search_path = public;', r.signature),
      'تأكد أن الدالة لا تعتمد على دوال من مخطط extensions قبل التطبيق.',
      '{}'::jsonb
    );
  END LOOP;

  -- 5. Views that ignore RLS and are readable from the browser (checks 10, 11)
  FOR r IN
    SELECT c.relname,
           has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
           has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
      AND NOT coalesce(c.reloptions::text[] && ARRAY['security_invoker=true', 'security_invoker=on'], false)
      AND NOT (c.relname = ANY (allowed_views))
      AND (has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'SELECT'))
  LOOP
    findings := findings || public.security_finding_json(
      'view_bypasses_rls', 26, 'database',
      CASE WHEN r.anon_select THEN 'high' ELSE 'medium' END,
      r.relname,
      'عرض (View) يتجاوز قواعد الحماية: ' || r.relname,
      'View bypasses RLS: ' || r.relname,
      'العرض يعمل بصلاحيات مالكه وليس بصلاحيات من يقرأه، ومتاح لـ '
        || CASE WHEN r.anon_select THEN 'الزوار والمستخدمين المسجلين' ELSE 'كل المستخدمين المسجلين' END || '.',
      'أي ' || CASE WHEN r.anon_select THEN 'زائر' ELSE 'مستخدم مسجّل' END
        || ' يرى كل ما يعرضه العرض بغض النظر عن صلاحياته.',
      'manual',
      format('REVOKE SELECT ON public.%I FROM anon;  -- أو: ALTER VIEW public.%I SET (security_invoker = true);', r.relname, r.relname),
      'إذا كان العرض مصمماً ليعرض بيانات مجهّلة عبر الشركات، اسحب الصلاحية من الزوار وأضف شرطاً يقصره على العملاء.',
      jsonb_build_object('anon', r.anon_select, 'authenticated', r.auth_select)
    );
  END LOOP;

  -- 6. Storage buckets (check 18)
  BEGIN
    FOR r IN
      SELECT b.id, b.public
      FROM storage.buckets b
      WHERE b.public
    LOOP
      IF r.id = ANY (allowed_buckets) THEN
        CONTINUE;
      ELSIF r.id IN ('resumes', 'applicant-attachments', 'backups') OR r.id ~* '(resume|backup|private|document|attach)' THEN
        findings := findings || public.security_finding_json(
          'bucket_public_sensitive', 28, 'storage', 'critical', r.id,
          'مستودع ملفات حساس مفتوح للعامة: ' || r.id,
          'Sensitive storage bucket is public: ' || r.id,
          'المستودع معلَّم كعام، فكل ملف فيه يُفتح برابط مباشر بدون تسجيل دخول.',
          'سير ذاتية أو نسخ احتياطية تُحمَّل من أي شخص يعرف أو يخمّن مسار الملف.',
          'auto',
          format('UPDATE storage.buckets SET public = false WHERE id = %L;', r.id),
          'النظام يعرض هذه الملفات بروابط مؤقتة موقّعة، فجعل المستودع خاصاً لا يكسر شيئاً.',
          '{}'::jsonb
        );
      ELSE
        findings := findings || public.security_finding_json(
          'bucket_public_unreviewed', 28, 'storage', 'low', r.id,
          'مستودع ملفات عام غير مراجَع: ' || r.id,
          'Unreviewed public bucket: ' || r.id,
          'المستودع عام وغير موجود في قائمة المستودعات العامة المقصودة.',
          'أي ملف يُرفع له يصبح متاحاً للجميع.',
          'manual',
          format('UPDATE storage.buckets SET public = false WHERE id = %L;', r.id),
          'إذا كان عاماً عن قصد (صور وشعارات) اضغط "مقصود".',
          '{}'::jsonb
        );
      END IF;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 7. Server-side 2FA switch (checks 2, 7)
  BEGIN
    SELECT bool_or(two_factor_enabled) INTO v_bool FROM public.site_settings;
    IF NOT coalesce(v_bool, false) THEN
      findings := findings || public.security_finding_json(
        'two_factor_disabled', 30, 'accounts', 'medium', 'site_settings',
        'التحقق بخطوتين للإدارة غير مفعّل',
        'Admin two-factor authentication is off',
        'دخول لوحة الإدارة يكتفي بكلمة السر.',
        'لو تسرّبت كلمة سر أي مدير، يدخل المهاجم مباشرة على كل بيانات المتقدمين والعملاء.',
        'manual',
        'UPDATE public.site_settings SET two_factor_enabled = true;',
        'فعّله من الإعدادات ← الأمان، لكن بعد ضبط إرسال الإيميل الخاص (SMTP) في Supabase حتى تصل رموز التحقق. أمر الطوارئ للتعطيل: UPDATE public.site_settings SET two_factor_enabled = false;',
        '{}'::jsonb
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 8. Staff account hygiene (checks 7, 8)
  BEGIN
    FOR r IN
      SELECT u.id, u.email, u.last_sign_in_at, u.email_confirmed_at, array_agg(DISTINCT ur.role::text) AS roles
      FROM auth.users u
      JOIN public.user_roles ur ON ur.user_id = u.id
      LEFT JOIN public.profiles p ON p.user_id = u.id
      WHERE coalesce(p.is_active, true)
      GROUP BY u.id, u.email, u.last_sign_in_at, u.email_confirmed_at
      HAVING u.last_sign_in_at IS NULL OR u.last_sign_in_at < now() - interval '90 days'
    LOOP
      findings := findings || public.security_finding_json(
        'stale_staff_account', 30, 'accounts',
        CASE WHEN 'admin' = ANY (r.roles) THEN 'medium' ELSE 'low' END,
        r.id::text,
        'حساب موظف نشط لم يُستخدم منذ مدة: ' || coalesce(r.email, r.id::text),
        'Active staff account unused for 90+ days',
        'الحساب (' || array_to_string(r.roles, ', ') || ') '
          || CASE WHEN r.last_sign_in_at IS NULL THEN 'لم يسجّل دخولاً أبداً.'
                  ELSE 'آخر دخول له: ' || to_char(r.last_sign_in_at, 'YYYY-MM-DD') || '.' END,
        'الحسابات المهملة هدف سهل: لو تسرّبت كلمة سرها لن يلاحظ أحد الدخول غير المعتاد.',
        'manual',
        format('UPDATE public.profiles SET is_active = false WHERE user_id = %L;', r.id),
        'عطّل الحساب من المستخدمين والصلاحيات إذا لم يعد صاحبه يعمل معك.',
        jsonb_build_object('roles', r.roles, 'last_sign_in_at', r.last_sign_in_at)
      );
    END LOOP;

    SELECT count(DISTINCT ur.user_id) INTO v_count
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role = 'admin'::app_role AND coalesce(p.is_active, true);
    IF v_count > 5 THEN
      findings := findings || public.security_finding_json(
        'too_many_admins', 30, 'accounts', 'low', 'admin_count',
        'عدد المدراء كبير (' || v_count || ')',
        'Many admin accounts (' || v_count || ')',
        'كل مدير يملك صلاحية كاملة على كل البيانات.',
        'كل حساب مدير إضافي يوسّع فرص الاختراق.',
        'manual', NULL,
        'راجع قائمة المدراء وأعط من لا يحتاج الصلاحية الكاملة دوراً أقل.',
        jsonb_build_object('admins', v_count)
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 9. Secrets stored in the database (checks 1, 22)
  BEGIN
    SELECT value INTO v_text FROM public.app_secrets WHERE key = 'cron_shared_secret';
    IF v_text IS NULL OR length(v_text) < 32 THEN
      findings := findings || public.security_finding_json(
        'cron_secret_weak', 29, 'secrets',
        CASE WHEN v_text IS NULL THEN 'high' ELSE 'medium' END,
        'cron_shared_secret',
        CASE WHEN v_text IS NULL THEN 'المفتاح السري للمهام المجدولة غير موجود' ELSE 'المفتاح السري للمهام المجدولة قصير' END,
        'Cron shared secret missing or short',
        'المهام المجدولة (النسخ الاحتياطي، التنبيهات، الفحص الدوري) تتحقق من هوية المستدعي بهذا المفتاح.',
        CASE WHEN v_text IS NULL
          THEN 'المهام المجدولة ترفض كل الطلبات، فالنسخ الاحتياطي والتنبيهات لا تعمل.'
          ELSE 'مفتاح قصير أسهل في التخمين، فيقدر شخص تشغيل المهام المجدولة بنفسه.' END,
        'auto',
        'INSERT INTO public.app_secrets (key, value) VALUES (''cron_shared_secret'', replace(gen_random_uuid()::text, ''-'', '''') || replace(gen_random_uuid()::text, ''-'', '''')) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;',
        'الإصلاح يولّد مفتاحاً عشوائياً جديداً. المهام المجدولة تقرأه في كل تشغيل فلا تحتاج أي تعديل آخر.',
        '{}'::jsonb
      );
    END IF;

    SELECT value INTO v_text FROM public.app_secrets WHERE key = 'delete_pin';
    IF v_text IS NOT NULL AND v_text NOT LIKE 'pbkdf2$%' THEN
      findings := findings || public.security_finding_json(
        'delete_pin_plaintext', 1, 'secrets', 'medium', 'delete_pin',
        'رمز الحذف (PIN) محفوظ كنص واضح',
        'Delete PIN stored in plain text',
        'رمز تأكيد الحذف مخزّن بدون تشفير.',
        'أي شخص يصل لجدول الأسرار أو لنسخة احتياطية يعرف الرمز مباشرة.',
        'manual', NULL,
        'أعد تعيين الرمز من الإعدادات ← الأمان ← رمز الحذف؛ النظام يحفظه مشفّراً تلقائياً.',
        '{}'::jsonb
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 10. Scheduled job failures (check 25)
  BEGIN
    FOR r IN
      SELECT j.jobname, count(*) AS failures, max(d.start_time) AS last_failure
      FROM cron.job_run_details d
      JOIN cron.job j ON j.jobid = d.jobid
      WHERE d.status = 'failed' AND d.start_time > now() - interval '48 hours'
      GROUP BY j.jobname
    LOOP
      findings := findings || public.security_finding_json(
        'cron_job_failing', 33, 'resilience', 'medium', r.jobname,
        'مهمة مجدولة تفشل: ' || r.jobname,
        'Scheduled job failing: ' || r.jobname,
        'فشلت ' || r.failures || ' مرة خلال آخر 48 ساعة.',
        'مهام مثل النسخ الاحتياطي أو التنبيهات أو الفحص الدوري متوقفة دون أن يلاحظ أحد.',
        'manual',
        format('SELECT status, return_message, start_time FROM cron.job_run_details d JOIN cron.job j USING (jobid) WHERE j.jobname = %L ORDER BY start_time DESC LIMIT 5;', r.jobname),
        'شغّل الأمر في محرر SQL لقراءة سبب الفشل.',
        jsonb_build_object('failures', r.failures, 'last_failure', r.last_failure)
      );
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 11. Backups (resilience)
  BEGIN
    IF to_regclass('public.backup_runs') IS NOT NULL THEN
      EXECUTE 'SELECT max(created_at) FROM public.backup_runs WHERE status = ''success''' INTO v_ts;
      IF v_ts IS NULL OR v_ts < now() - interval '48 hours' THEN
        findings := findings || public.security_finding_json(
          'backup_stale', 31, 'resilience', 'high', 'backup_runs',
          'لا توجد نسخة احتياطية حديثة',
          'No recent successful backup',
          CASE WHEN v_ts IS NULL THEN 'لا توجد أي نسخة احتياطية ناجحة مسجلة.'
               ELSE 'آخر نسخة احتياطية ناجحة: ' || to_char(v_ts, 'YYYY-MM-DD HH24:MI') || '.' END,
          'لو صار حذف بالخطأ أو اختراق، تضيع بيانات الأيام الأخيرة بدون إمكانية استرجاع.',
          'manual', NULL,
          'افتح الإعدادات ← النسخ الاحتياطي وشغّل نسخة يدوية، ثم تحقق من نتيجة المهمة المجدولة "scheduled-backup".',
          jsonb_build_object('last_success', v_ts)
        );
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 12. Failed admin logins (check 2)
  BEGIN
    IF to_regclass('public.audit_log') IS NOT NULL THEN
      EXECUTE 'SELECT count(*) FROM public.audit_log WHERE action = ''LOGIN_FAILED'' AND occurred_at > now() - interval ''24 hours''' INTO v_count;
      IF v_count >= 20 THEN
        findings := findings || public.security_finding_json(
          'failed_login_spike', 2, 'accounts', CASE WHEN v_count >= 100 THEN 'high' ELSE 'medium' END, 'audit_log',
          'محاولات دخول فاشلة كثيرة (' || v_count || ' خلال 24 ساعة)',
          'Failed login spike',
          'عدد كبير من محاولات الدخول أو رموز التحقق الخاطئة في آخر 24 ساعة.',
          'قد يكون أحد يحاول تخمين كلمات السر أو رموز التحقق.',
          'manual',
          'SELECT user_email, summary, occurred_at FROM public.audit_log WHERE action = ''LOGIN_FAILED'' ORDER BY occurred_at DESC LIMIT 50;',
          'راجع الحسابات المستهدفة في سجل النظام، وغيّر كلمات سرها إن لزم.',
          jsonb_build_object('count_24h', v_count)
        );
      END IF;

      EXECUTE 'SELECT count(*) FROM public.audit_log WHERE occurred_at < now() - interval ''365 days''' INTO v_count;
      IF v_count > 0 THEN
        findings := findings || public.security_finding_json(
          'audit_retention_exceeded', 38, 'privacy', 'medium', 'audit_log',
          'سجل التدقيق يحتفظ ببيانات أقدم من سنة (' || v_count || ' سجل)',
          'Audit log retains data beyond 1 year',
          'سجل التدقيق يحفظ نسخاً كاملة من بيانات المتقدمين عند كل تعديل، ومدة الاحتفاظ المحددة سنة.',
          'بيانات شخصية لمتقدمين محذوفين تبقى بلا نهاية، وتزيد الضرر لو صار تسريب.',
          'manual',
          'DELETE FROM public.audit_log WHERE occurred_at < now() - interval ''365 days'';',
          'الحذف نهائي؛ تأكد من وجود نسخة احتياطية إن احتجت السجلات القديمة.',
          jsonb_build_object('rows', v_count)
        );
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 13. Error spike (check 25)
  BEGIN
    IF to_regclass('public.error_log') IS NOT NULL THEN
      EXECUTE 'SELECT count(*) FROM public.error_log WHERE severity IN (''error'', ''critical'') AND created_at > now() - interval ''24 hours''' INTO v_count;
      IF v_count >= 50 THEN
        findings := findings || public.security_finding_json(
          'error_spike', 32, 'resilience', CASE WHEN v_count >= 500 THEN 'high' ELSE 'low' END, 'error_log',
          'أخطاء كثيرة في الموقع (' || v_count || ' خلال 24 ساعة)',
          'Error spike',
          'عدد غير طبيعي من الأخطاء المسجلة.',
          'قد يكون جزء من الموقع معطلاً للمستخدمين، أو يتعرض لهجوم يولّد أخطاء.',
          'manual', NULL,
          'افتح صحة النظام ← سجل الأخطاء لمعرفة الرسائل الأكثر تكراراً.',
          jsonb_build_object('count_24h', v_count)
        );
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 14. Extensions installed in the public schema (check 10)
  FOR r IN
    SELECT e.extname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE n.nspname = 'public'
  LOOP
    findings := findings || public.security_finding_json(
      'extension_in_public', 26, 'database', 'low', r.extname,
      'إضافة قاعدة بيانات مثبتة في المخطط العام: ' || r.extname,
      'Extension installed in public schema: ' || r.extname,
      'دوال الإضافة تصبح ظاهرة عبر واجهة البيانات العامة.',
      'قد تُستدعى دوال الإضافة من المتصفح بشكل غير مقصود.',
      'manual', NULL,
      'انقلها لمخطط extensions من لوحة Supabase ← Database ← Extensions (قد يتطلب إعادة تثبيت).',
      '{}'::jsonb
    );
  END LOOP;

  -- 15. Known business-logic risks found by the code audit, detected from
  --     the live policy definitions so they clear automatically once fixed.
  FOR r IN
    SELECT p.tablename, p.policyname, p.cmd, coalesce(p.with_check, '') AS with_check
    FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'talent_exchange_listings'
      AND p.cmd IN ('ALL', 'INSERT', 'UPDATE')
      AND coalesce(p.with_check, p.qual, '') LIKE '%get_my_client_organization_id%'
      AND coalesce(p.with_check, '') NOT LIKE '%consent_status%'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid = 'public.talent_exchange_listings'::regclass AND NOT t.tgisinternal
        AND t.tgname LIKE '%consent%'
    ) THEN
      findings := findings || public.security_finding_json(
        'talent_consent_self_confirm', 35, 'business_logic', 'medium', r.tablename || '/' || r.policyname,
        'الشركة تقدر تعتمد موافقة الموظف بنفسها في سوق الكفاءات',
        'Client can self-confirm employee consent',
        'سياسة "' || r.policyname || '" تسمح للشركة بتعديل حالة الإعلان والموافقة مباشرة.',
        'بيانات الموظف (الاسم والجوال والإيميل) تُباع لشركات أخرى بدون موافقته الفعلية.',
        'manual', NULL,
        'يحتاج تعديل في الكود: الشركة تنشئ مسودة فقط، وحالة الموافقة تتغير من رابط الموظف وحده.',
        jsonb_build_object('policy', r.policyname, 'cmd', r.cmd)
      );
    END IF;
  END LOOP;

  FOR r IN
    SELECT p.policyname, coalesce(p.with_check, '') AS with_check
    FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = 'hr_form_submissions'
      AND p.cmd = 'UPDATE'
      AND coalesce(p.with_check, '') LIKE '%requested_by%'
      AND coalesce(p.with_check, '') NOT LIKE '%status%'
      AND NOT EXISTS (
        SELECT 1 FROM pg_trigger t
        WHERE t.tgrelid = 'public.hr_form_submissions'::regclass AND NOT t.tgisinternal
          AND t.tgname LIKE '%guard_hr_form%'
      )
  LOOP
    findings := findings || public.security_finding_json(
      'hr_form_self_approve', 35, 'business_logic', 'medium', 'hr_form_submissions/' || r.policyname,
      'الموظف يقدر يعتمد نموذجه الإداري بنفسه',
      'Requester can self-approve HR forms',
      'سياسة "' || r.policyname || '" لا تقيّد الحالة الجديدة للطلب.',
      'صاحب الطلب يغيّر حالته إلى "معتمد" ويتجاوز سلسلة الاعتماد.',
      'manual', NULL,
      'يحتاج تعديل سياسة التحديث لتسمح فقط بحالتي مسودة/مرسل لصاحب الطلب.',
      jsonb_build_object('policy', r.policyname)
    );
  END LOOP;

  -- 16. Public functions without a rate limit (check 2)
  FOR r IN
    SELECT p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND p.proname = ANY (allowed_fns)
      AND p.proname IN ('find_duplicate_applicant', 'update_existing_application', 'track_application_status')
      AND position('check_rate_limit' IN p.prosrc) = 0
  LOOP
    findings := findings || public.security_finding_json(
      'public_function_no_rate_limit', 2, 'accounts', 'low', r.proname,
      'دالة عامة بدون حد محاولات: ' || r.proname,
      'Public function without rate limit: ' || r.proname,
      'الدالة متاحة للزوار ولا تستخدم check_rate_limit.',
      'شخص يكرر الطلبات آلياً لتخمين بيانات المتقدمين أو إرهاق قاعدة البيانات.',
      'manual', NULL,
      'أضف استدعاء check_rate_limit في بداية الدالة مثل find_duplicate_applicant.',
      '{}'::jsonb
    );
  END LOOP;

  RETURN findings;
END;
$$;

-- ---------------------------------------------------------------------------
-- Whitelisted fixes
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_security_fix(_check_id text, _object_ref text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_oid oid;
  v_sig text;
  v_anon boolean;
  v_auth boolean;
  v_applied text;
  v_revert text;
BEGIN
  IF _check_id = 'definer_function_exposed' THEN
    v_oid := to_regprocedure('public.' || _object_ref);
    IF v_oid IS NULL THEN
      RAISE EXCEPTION 'Function % no longer exists', _object_ref;
    END IF;
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN
      RAISE EXCEPTION 'Function % is not SECURITY DEFINER', _object_ref;
    END IF;
    IF (SELECT proname FROM pg_proc WHERE oid = v_oid) IN (SELECT name FROM public.security_scan_allowlist WHERE kind = 'function') THEN
      RAISE EXCEPTION 'Function % is on the allowlist', _object_ref;
    END IF;
    IF position((SELECT proname FROM pg_proc WHERE oid = v_oid) || '(' IN public.security_function_references()) > 0 THEN
      RAISE EXCEPTION 'Function % is used by a policy, default or constraint', _object_ref;
    END IF;
    v_sig := v_oid::regprocedure::text;
    v_anon := has_function_privilege('anon', v_oid, 'EXECUTE');
    v_auth := has_function_privilege('authenticated', v_oid, 'EXECUTE');
    v_applied := format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig);
    EXECUTE v_applied;
    v_revert := CASE
      WHEN v_anon AND v_auth THEN format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', v_sig)
      WHEN v_anon THEN format('GRANT EXECUTE ON FUNCTION %s TO anon', v_sig)
      WHEN v_auth THEN format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_sig)
    END;

  ELSIF _check_id = 'bucket_public_sensitive' THEN
    IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = _object_ref AND public) THEN
      RAISE EXCEPTION 'Bucket % is not public', _object_ref;
    END IF;
    v_applied := format('UPDATE storage.buckets SET public = false WHERE id = %L', _object_ref);
    EXECUTE v_applied;
    v_revert := format('UPDATE storage.buckets SET public = true WHERE id = %L', _object_ref);

  ELSIF _check_id = 'cron_secret_weak' THEN
    INSERT INTO public.app_secrets (key, value)
    VALUES (
      'cron_shared_secret',
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
    )
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
    v_applied := 'rotate app_secrets.cron_shared_secret (new random 64-character value)';
    v_revert := NULL;

  ELSE
    RAISE EXCEPTION 'No automatic fix for check %', _check_id;
  END IF;

  RETURN jsonb_build_object('applied_sql', v_applied, 'revert_sql', v_revert);
END;
$$;

CREATE OR REPLACE FUNCTION public.revert_security_fix(_check_id text, _object_ref text, _revert_sql text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_oid oid;
  v_expected text[];
BEGIN
  -- The revert statement is rebuilt here and compared, never trusted as-is.
  IF _check_id = 'definer_function_exposed' THEN
    v_oid := to_regprocedure('public.' || _object_ref);
    IF v_oid IS NULL THEN
      RAISE EXCEPTION 'Function % no longer exists', _object_ref;
    END IF;
    v_expected := ARRAY[
      format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', v_oid::regprocedure),
      format('GRANT EXECUTE ON FUNCTION %s TO anon', v_oid::regprocedure),
      format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_oid::regprocedure)
    ];
  ELSIF _check_id = 'bucket_public_sensitive' THEN
    v_expected := ARRAY[format('UPDATE storage.buckets SET public = true WHERE id = %L', _object_ref)];
  ELSE
    RAISE EXCEPTION 'Fix for check % cannot be reverted', _check_id;
  END IF;

  IF NOT (_revert_sql = ANY (v_expected)) THEN
    RAISE EXCEPTION 'Revert statement does not match the recorded fix';
  END IF;
  EXECUTE _revert_sql;
END;
$$;

REVOKE ALL ON FUNCTION public.security_scan_db_checks() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.security_function_references() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_function_references() TO service_role;
REVOKE ALL ON FUNCTION public.apply_security_fix(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revert_security_fix(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_scan_db_checks() TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_security_fix(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.revert_security_fix(text, text, text) TO service_role;

-- ---------------------------------------------------------------------------
-- Seed: the 2026-12-08 code audit (40 checks)
-- ---------------------------------------------------------------------------
INSERT INTO public.security_code_audit_items (check_number, status, severity, title_ar, location, impact_ar, fix_ar, audited_at)
SELECT * FROM (VALUES
  (1, 'pass', NULL, 'كلمات السر تديرها Supabase Auth، ورمز الحذف مشفّر بـ PBKDF2', NULL, NULL, NULL, DATE '2026-12-08'),
  (2, 'fail', 'low', 'رمز الحذف ومتابعة حالة الطلب بدون حد محاولات', 'supabase/functions/verify-delete-pin/index.ts:111', 'تخمين رمز الحذف أو بيانات المتقدمين بالتكرار.', 'إضافة قفل بعد عدة محاولات وحد محاولات لدالة track_application_status.', DATE '2026-12-08'),
  (3, 'pass', NULL, 'استرجاع كلمة السر عبر Supabase (رمز عشوائي، ينتهي، مرة واحدة)', NULL, NULL, NULL, DATE '2026-12-08'),
  (4, 'pass', NULL, 'الجلسات تُلغى من الخادم عند الخروج، ومهلة خمول للإدارة', NULL, NULL, NULL, DATE '2026-12-08'),
  (5, 'pass', NULL, 'التوكنات يتحقق منها Supabase، ولا فك يدوي للتوكن', NULL, NULL, NULL, DATE '2026-12-08'),
  (6, 'fail', 'low', 'متابعة الطلب تكشف حالة متقدم لمن يعرف إيميله وجواله', 'supabase/migrations/20260612150000_*.sql:7', 'معرفة أن شخصاً قدّم ورؤية حالة طلبه.', 'حد محاولات وإرسال الحالة بالإيميل بدل عرضها.', DATE '2026-12-08'),
  (7, 'fail', 'medium', 'أي شخص يقدر يعدّل طلب متقدم بمعرفة اسمه وإيميله وجواله', 'supabase/migrations/20261009010000_launch_hardening.sql:116', 'تبديل السيرة الذاتية أو بيانات متقدم آخر.', 'طلب تأكيد عبر رابط إيميل قبل التعديل.', DATE '2026-12-08'),
  (8, 'fail', 'high', 'الدوال الخلفية للإدارة لا تفرض التحقق بخطوتين', 'supabase/functions/manage-user/index.ts:50', 'كلمة سر مسرّبة تكفي لإنشاء مدير جديد أو استرجاع نسخة.', 'فحص الدور والتحقق بخطوتين بتوكن المستخدم نفسه في كل دالة إدارية.', DATE '2026-12-08'),
  (9, 'fail', 'medium', 'الشركة تعتمد موافقة الموظف بنفسها في سوق الكفاءات', 'supabase/migrations/20260930010000_talent_exchange.sql:66', 'بيع بيانات موظف بدون موافقته.', 'السماح للشركة بالمسودة فقط وتغيير الموافقة من رابط الموظف.', DATE '2026-12-08'),
  (10, 'fail', 'medium', 'عرض الكفاءات المجهّلة يتجاوز RLS ومتاح لكل مستخدم مسجّل', 'supabase/migrations/20260930010000_talent_exchange.sql:93', 'رواتب ومواقع وأسباب استغناء تظهر لأي حساب مسجّل.', 'حصر العرض على العملاء المشتركين وسحب الصلاحية من الزوار.', DATE '2026-12-08'),
  (11, 'fail', 'medium', 'ملف المتقدم يظهر للعميل ببيانات ومستندات قبل الكشف المدفوع', 'supabase/functions/client-applicant-profile/index.ts:32', 'تجاوز الدفع بقراءة المستندات.', 'إخفاء المستندات والبيانات الشخصية حتى الكشف.', DATE '2026-12-08'),
  (12, 'fail', 'medium', 'اعتماد النماذج الإدارية ذاتياً، وتعديل حقل "نشط" في الملف الشخصي', 'supabase/migrations/20260805010000_*.sql:203', 'تجاوز سلسلة الاعتماد.', 'تقييد الحالة المسموحة لصاحب الطلب.', DATE '2026-12-08'),
  (13, 'pass', NULL, 'لا توجد حسابات أو مسارات تجريبية', NULL, NULL, NULL, DATE '2026-12-08'),
  (14, 'fail', 'medium', 'لا حد لطول نصوص الذكاء الاصطناعي وإيميلات التأكيد قابلة للتكرار', 'supabase/functions/client-ai-job-match/index.ts:217', 'فاتورة ذكاء اصطناعي كبيرة أو استغلال نطاق الإيميل.', 'حد للطول وعدد الطلبات، وإيميل تأكيد واحد لكل طلب.', DATE '2026-12-08'),
  (15, 'pass', NULL, 'كل الاستعلامات مربوطة المتغيرات', NULL, NULL, NULL, DATE '2026-12-08'),
  (16, 'pass', NULL, 'لا يوجد XSS، والإيميلات تُرسل كنص مُرمَّز', NULL, NULL, NULL, DATE '2026-12-08'),
  (17, 'na', NULL, 'الدخول بتوكن وليس بكوكيز', NULL, NULL, NULL, DATE '2026-12-08'),
  (18, 'fail', 'low', 'نوع الملف المرفوع يُؤخذ من المتصفح، وروابط سيرة خارجية مقبولة', 'supabase/functions/upload-file/index.ts:199', 'ملف يُعرض كصفحة احتيال عند فتحه.', 'تحديد النوع من محتوى الملف وقبول روابط التخزين الداخلي فقط.', DATE '2026-12-08'),
  (19, 'fail', 'high', 'الرصيد يُخصم بقيمة مقروءة مسبقاً (سباق طلبات)', 'supabase/functions/reveal-candidate/index.ts:162', 'كشف عدة مرشحين بخصم رصيد واحد.', 'خصم ذري داخل قاعدة البيانات.', DATE '2026-12-08'),
  (20, 'na', NULL, 'لا توجد بوابة دفع', NULL, NULL, NULL, DATE '2026-12-08'),
  (21, 'pass', NULL, 'ترويسات الأمان مضبوطة و CORS بدون بيانات اعتماد', NULL, NULL, NULL, DATE '2026-12-08'),
  (22, 'pass', NULL, 'لا مفاتيح سرية في الكود ولا في المتصفح', NULL, NULL, NULL, DATE '2026-12-08'),
  (23, 'pass', NULL, 'ملفات .env خارج git ولا أسرار في التاريخ', NULL, NULL, NULL, DATE '2026-12-08'),
  (24, 'fail', 'medium', 'مكتبات فيها ثغرات معروفة (xlsx، react-router-dom)', 'package.json', 'ملف إكسل مُعدّ خصيصاً يعطل الصفحة.', 'تحديث المكتبات واستبدال xlsx بالنسخة الرسمية الأحدث.', DATE '2026-12-08'),
  (25, 'fail', 'low', 'رسائل خطأ داخلية من قاعدة البيانات تصل للمستخدم', 'supabase/functions/talent-exchange-consent/index.ts:31', 'المهاجم يعرف أسماء الجداول والأعمدة.', 'رسالة عامة للمستخدم والتفاصيل في سجلات الخادم.', DATE '2026-12-08'),
  (26, 'unverified', 'high', 'دوال داخلية (منها restore_from_backup) قد تكون متاحة للزوار بسبب الصلاحيات الافتراضية في Supabase', 'supabase/migrations/20260623100000_*.sql:145', 'مسح أو تعديل الجداول من أي زائر إن كانت الصلاحية باقية.', 'الفاحص الحي يكشفها ويصلحها بضغطة.', DATE '2026-12-08'),
  (27, 'unverified', 'medium', 'إعدادات الدخول في لوحة Supabase (التسجيل العام، SMTP خاص، طول كلمة السر)', 'لوحة Supabase ← Authentication', 'حسابات تُنشأ من أي شخص، أو رموز تحقق لا تصل.', 'الفاحص الحي يفحص التسجيل العام؛ اضبط SMTP خاص عبر Resend.', DATE '2026-12-08'),
  (28, 'fail', 'low', 'مستودع ad-assets يمكن استعراض محتوياته، ولا حدود أنواع وأحجام على المستودعات العامة', 'supabase/migrations/20260421144759_*.sql:5', 'معرفة أسماء كل الملفات المرفوعة.', 'حصر الاستعراض بالمدراء وضبط allowed_mime_types و file_size_limit.', DATE '2026-12-08'),
  (29, 'pass', NULL, 'مفتاح المهام المجدولة يُقرأ وقت التشغيل، ورمز الحذف مشفّر', NULL, NULL, NULL, DATE '2026-12-08'),
  (30, 'unverified', 'medium', 'عدد المدراء والحسابات المهملة وتفعيل التحقق بخطوتين', NULL, 'حساب مهمل أو بلا تحقق بخطوتين يسهّل الاختراق.', 'الفاحص الحي يتحقق منها في كل فحص.', DATE '2026-12-08'),
  (31, 'unverified', 'medium', 'النسخ الاحتياطي موجود (داخلي و OneDrive / Google Drive) لكن لم تُجرَّب عملية استرجاع كاملة', NULL, 'اكتشاف أن النسخة لا تعمل وقت الحاجة.', 'تجربة استرجاع كاملة على مشروع تجريبي مرة كل ربع سنة.', DATE '2026-12-08'),
  (32, 'pass', NULL, 'تنبيهات الأعطال بالإيميل و Slack، وتسجيل أعطال الزوار', NULL, NULL, NULL, DATE '2026-12-08'),
  (33, 'pass', NULL, 'المهام المجدولة محمية بمفتاح سري', NULL, NULL, NULL, DATE '2026-12-08'),
  (34, 'fail', 'high', 'خصم الرصيد غير ذري في دوال الكشف', 'supabase/functions/reveal-candidate/index.ts:162', 'كشف عدة مرشحين بخصم رصيد واحد.', 'خصم ذري داخل قاعدة البيانات.', DATE '2026-12-08'),
  (35, 'fail', 'medium', 'الشركة تعتمد موافقة الموظف بنفسها، والموظف يعتمد نموذجه الإداري بنفسه', 'supabase/migrations/20260930010000_talent_exchange.sql:66', 'بيع بيانات موظف بدون موافقته، وتجاوز سلسلة الاعتماد.', 'تقييد الحالات المسموحة لكل طرف.', DATE '2026-12-08'),
  (36, 'fail', 'medium', 'لا حد لنصوص الذكاء الاصطناعي، وإيميل التأكيد يتكرر بلا حد', 'supabase/functions/client-ai-job-match/index.ts:217', 'فاتورة ذكاء اصطناعي كبيرة أو استغلال نطاق الإيميل.', 'حد للطول والعدد لكل مستخدم، وإيميل تأكيد واحد لكل طلب.', DATE '2026-12-08'),
  (37, 'pass', NULL, 'جلب الروابط الخارجية يمنع العناوين الداخلية ويعيد الفحص بعد كل تحويل', NULL, NULL, NULL, DATE '2026-12-08'),
  (38, 'fail', 'medium', 'مدد الاحتفاظ غير مطبّقة؛ بيانات المتقدمين تبقى في سجل التدقيق وسلة المحذوفات', 'supabase/migrations/20260419123039_*.sql:90', 'بيانات شخصية تبقى بلا نهاية وتكبّر الضرر لو صار تسريب.', 'حذف مجدول حسب مدد الاحتفاظ وإخفاء الحقول الشخصية من السجلات.', DATE '2026-12-08'),
  (39, 'fail', 'low', 'روابط سرية (تقرير تنفيذي، موافقة موظف) تُحفظ كاملة في سجل الأخطاء', 'src/lib/errorLog.ts:52', 'من يقرأ السجل يستخدم الرابط السري.', 'حفظ مسار الصفحة بدون الرموز.', DATE '2026-12-08'),
  (40, 'unverified', 'medium', 'مكان استضافة البيانات الشخصية وطلبات أصحاب البيانات وفق نظام حماية البيانات الشخصية (PDPL)', NULL, 'مخالفة نظامية محتملة.', 'مراجعة مستشار قانوني.', DATE '2026-12-08')
) AS seed(check_number, status, severity, title_ar, location, impact_ar, fix_ar, audited_at)
WHERE NOT EXISTS (SELECT 1 FROM public.security_code_audit_items);

-- ---------------------------------------------------------------------------
-- Hourly tick; the function itself decides whether a scan is due based on
-- security_scan_settings.interval_hours.
-- ---------------------------------------------------------------------------
SELECT cron.schedule(
  'security-scanner',
  '17 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://pjopugzttogtpgtcsgbo.supabase.co/functions/v1/security-scanner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT value FROM public.app_secrets WHERE key = 'cron_shared_secret')
    ),
    body := '{"cron": true}'::jsonb
  );
  $$
);

NOTIFY pgrst, 'reload schema';
