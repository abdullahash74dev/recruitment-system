import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

import { ALLOW_ORIGIN } from "../_shared/cors.ts";
import { sendEmail } from "../_shared/resend.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOW_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

type Severity = "critical" | "high" | "medium" | "low" | "info";

type Finding = {
  check_id: string;
  check_number: number | null;
  category: string;
  severity: Severity;
  object_ref: string | null;
  fingerprint: string;
  title_ar: string;
  title_en?: string | null;
  detail_ar?: string | null;
  impact_ar?: string | null;
  fix_kind: "auto" | "manual" | "none";
  fix_sql?: string | null;
  fix_steps_ar?: string | null;
  evidence?: Record<string, unknown>;
};

const SEVERITY_RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };
const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 25, high: 10, medium: 4, low: 1, info: 0 };

// Tables that must never be readable with the public anon key.
const SENSITIVE_TABLES = [
  "applicants", "custom_answers", "profiles", "user_roles", "app_secrets", "error_log", "audit_log",
  "deleted_items", "client_organizations", "client_users", "candidate_reveals", "talent_exchange_listings",
  "talent_exchange_reveals", "backup_runs", "backups", "notifications", "interviews", "offer_letters",
  "phone_screenings", "message_log", "applicant_emails", "hr_form_submissions", "security_findings",
  "security_fix_log", "talent_pool",
];
const PRIVATE_BUCKETS = ["resumes", "applicant-attachments", "backups"];

function finding(f: Omit<Finding, "fingerprint">): Finding {
  return { ...f, fingerprint: `${f.check_id}:${f.object_ref ?? ""}` };
}

// Live probes from outside the database: what an anonymous visitor holding
// the public key can actually reach, auth settings, secrets and headers.
async function runLiveProbes(siteUrl: string | null): Promise<{ findings: Finding[]; probes: Record<string, unknown> }> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const findings: Finding[] = [];
  const probes: Record<string, unknown> = {};

  if (anonKey) {
    const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const readable: string[] = [];
    let probedTables = 0;
    await Promise.all(SENSITIVE_TABLES.map(async (table) => {
      const { data, error } = await anon.from(table).select("*").limit(1);
      if (!error) probedTables++;
      if (!error && Array.isArray(data) && data.length > 0) readable.push(table);
    }));
    probes.anon_tables_probed = probedTables;
    for (const table of readable) {
      findings.push(finding({
        check_id: "anon_can_read_table", check_number: 10, category: "live_probe", severity: "critical",
        object_ref: table,
        title_ar: `بيانات جدول ${table} مقروءة لأي زائر`,
        title_en: `Table ${table} readable with the public key`,
        detail_ar: "الفاحص طلب بيانات من هذا الجدول بالمفتاح العام الموجود في الموقع (بدون تسجيل دخول) ورجعت له بيانات فعلية.",
        impact_ar: "أي شخص يفتح أدوات المطوّر في المتصفح يقدر يسحب هذه البيانات كلها الآن.",
        fix_kind: "manual",
        fix_sql: `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;\n-- ثم راجع سياسات الجدول: SELECT policyname, roles, cmd, qual FROM pg_policies WHERE tablename = '${table}';`,
        fix_steps_ar: "فعّل RLS على الجدول واحذف أي سياسة تسمح للزوار (anon) بالقراءة.",
      }));
    }

    const { data: browseRows, error: browseErr } = await anon.from("talent_exchange_browse").select("*").limit(1);
    if (!browseErr && Array.isArray(browseRows) && browseRows.length > 0) {
      findings.push(finding({
        check_id: "anon_can_read_view", check_number: 11, category: "live_probe", severity: "high",
        object_ref: "talent_exchange_browse",
        title_ar: "عرض سوق الكفاءات مقروء لأي زائر",
        title_en: "Talent exchange view readable anonymously",
        detail_ar: "الفاحص قرأ بيانات من عرض سوق الكفاءات بدون تسجيل دخول.",
        impact_ar: "رواتب ومواقع وأسباب استغناء موظفين تظهر لأي شخص على الإنترنت.",
        fix_kind: "manual",
        fix_sql: "REVOKE SELECT ON public.talent_exchange_browse FROM anon;",
        fix_steps_ar: "اسحب صلاحية القراءة من الزوار.",
      }));
    }

    for (const bucket of PRIVATE_BUCKETS) {
      const { data, error } = await anon.storage.from(bucket).list("", { limit: 1 });
      if (!error && Array.isArray(data) && data.length > 0) {
        findings.push(finding({
          check_id: "anon_can_list_bucket", check_number: 28, category: "live_probe", severity: "critical",
          object_ref: bucket,
          title_ar: `ملفات مستودع ${bucket} ظاهرة لأي زائر`,
          title_en: `Bucket ${bucket} listable anonymously`,
          detail_ar: "الفاحص استعرض محتويات هذا المستودع بالمفتاح العام بدون تسجيل دخول.",
          impact_ar: "أي شخص يقدر يعرف أسماء الملفات ويحمّلها (سير ذاتية أو نسخ احتياطية).",
          fix_kind: "manual",
          fix_sql: `SELECT policyname, roles, cmd, qual FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND qual LIKE '%${bucket}%';`,
          fix_steps_ar: "احذف سياسة القراءة العامة على هذا المستودع من storage.objects، واجعل المستودع خاصاً.",
        }));
      }
    }

    try {
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
      if (res.ok) {
        const settings = await res.json();
        probes.auth_settings = { disable_signup: settings.disable_signup, mailer_autoconfirm: settings.mailer_autoconfirm };
        if (settings.disable_signup === false) {
          findings.push(finding({
            check_id: "public_signup_enabled", check_number: 27, category: "accounts", severity: "high",
            object_ref: "auth.disable_signup",
            title_ar: "التسجيل العام مفتوح في Supabase Auth",
            title_en: "Public sign-up is enabled",
            detail_ar: "أي شخص يقدر ينشئ حساباً بنفسه عبر واجهة Supabase مباشرة، مع أن النظام يضيف الموظفين والعملاء من لوحة الإدارة فقط.",
            impact_ar: "المهاجم ينشئ حساباً ويحصل على صلاحيات \"مستخدم مسجّل\"، فيصل لكل ما هو متاح لأي مستخدم مسجّل.",
            fix_kind: "manual",
            fix_steps_ar: "لوحة Supabase ← Authentication ← Sign In / Providers ← أطفئ \"Allow new users to sign up\". النظام لا يستخدم التسجيل الذاتي فلن يتأثر شيء.",
          }));
          if (settings.mailer_autoconfirm === true) {
            findings.push(finding({
              check_id: "email_autoconfirm", check_number: 27, category: "accounts", severity: "medium",
              object_ref: "auth.mailer_autoconfirm",
              title_ar: "الحسابات الجديدة تُفعَّل بدون تأكيد الإيميل",
              title_en: "Email auto-confirm is on",
              detail_ar: "مع التسجيل المفتوح، أي إيميل وهمي ينشئ حساباً فعّالاً فوراً.",
              impact_ar: "إنشاء حسابات وهمية بكميات بدون أي تحقق.",
              fix_kind: "manual",
              fix_steps_ar: "لوحة Supabase ← Authentication ← Sign In / Providers ← Email ← فعّل \"Confirm email\".",
            }));
          }
        }
      }
    } catch (e) {
      probes.auth_settings_error = String(e);
    }
  } else {
    probes.anon_probe_skipped = "SUPABASE_ANON_KEY not available";
  }

  const allowedOrigin = Deno.env.get("ALLOWED_ORIGIN");
  if (!allowedOrigin || allowedOrigin.trim() === "*") {
    findings.push(finding({
      check_id: "cors_wildcard", check_number: 21, category: "configuration", severity: "medium",
      object_ref: "ALLOWED_ORIGIN",
      title_ar: "الدوال الخلفية تقبل الطلبات من أي موقع (CORS مفتوح)",
      title_en: "Edge functions allow any origin",
      detail_ar: "المتغير ALLOWED_ORIGIN غير مضبوط، فكل الدوال ترد بـ Access-Control-Allow-Origin: *.",
      impact_ar: "أي موقع آخر يقدر يستدعي دوالك من متصفح زائره، فيسهّل هجمات الاحتيال لو سُرق توكن.",
      fix_kind: "manual",
      fix_steps_ar: `لوحة Supabase ← Edge Functions ← Secrets ← أضف ALLOWED_ORIGIN بقيمة رابط موقعك${siteUrl ? ` (${siteUrl})` : ""}.`,
    }));
  }
  if (!Deno.env.get("RESEND_API_KEY")) {
    findings.push(finding({
      check_id: "email_not_configured", check_number: 32, category: "configuration", severity: "medium",
      object_ref: "RESEND_API_KEY",
      title_ar: "إرسال الإيميل غير مضبوط في الدوال الخلفية",
      title_en: "Email sending not configured",
      detail_ar: "المفتاح RESEND_API_KEY غير موجود.",
      impact_ar: "تنبيهات الأمان والأعطال وإيميلات المتقدمين لا تُرسل، فلن تعرف بالمشكلة إلا لو فتحت اللوحة.",
      fix_kind: "manual",
      fix_steps_ar: "لوحة Supabase ← Edge Functions ← Secrets ← أضف RESEND_API_KEY من حسابك في Resend.",
    }));
  }

  if (siteUrl) {
    try {
      const res = await fetch(siteUrl, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      const h = res.headers;
      const csp = h.get("content-security-policy") || "";
      const missing: string[] = [];
      if (!csp) missing.push("Content-Security-Policy");
      if (!h.get("strict-transport-security")) missing.push("Strict-Transport-Security");
      if (!h.get("x-frame-options") && !csp.includes("frame-ancestors")) missing.push("X-Frame-Options");
      if (!h.get("x-content-type-options")) missing.push("X-Content-Type-Options");
      if (!h.get("referrer-policy")) missing.push("Referrer-Policy");
      probes.headers_checked = siteUrl;
      if (missing.length) {
        findings.push(finding({
          check_id: "security_headers_missing", check_number: 21, category: "configuration",
          severity: missing.includes("Content-Security-Policy") || missing.includes("Strict-Transport-Security") ? "medium" : "low",
          object_ref: siteUrl,
          title_ar: "ترويسات أمان ناقصة في الموقع",
          title_en: "Missing security headers",
          detail_ar: `الترويسات الناقصة: ${missing.join("، ")}.`,
          impact_ar: "الموقع أضعف أمام حقن السكربتات وتضمينه داخل مواقع احتيال وفتحه بدون تشفير.",
          fix_kind: "manual",
          fix_steps_ar: "أضف الترويسات الناقصة في ملف vercel.json ← headers ثم أعد النشر.",
          evidence: { missing },
        }));
      }
      if (siteUrl.startsWith("https://")) {
        const plain = await fetch(siteUrl.replace(/^https:/, "http:"), { redirect: "manual", signal: AbortSignal.timeout(10_000) })
          .catch(() => null);
        const location = plain?.headers.get("location") || "";
        if (plain && !(plain.status >= 300 && plain.status < 400 && location.startsWith("https://"))) {
          findings.push(finding({
            check_id: "https_not_enforced", check_number: 21, category: "configuration", severity: "medium",
            object_ref: siteUrl,
            title_ar: "الموقع يفتح بدون تشفير (http)",
            title_en: "HTTPS not enforced",
            detail_ar: "طلب الموقع عبر http لم يُحوَّل إلى https.",
            impact_ar: "بيانات الدخول قد تُرسل بدون تشفير على شبكات الواي فاي العامة.",
            fix_kind: "manual",
            fix_steps_ar: "فعّل التحويل الإجباري إلى HTTPS من إعدادات النطاق في Vercel.",
          }));
        }
      }
    } catch (e) {
      probes.headers_error = String(e);
    }
  } else {
    findings.push(finding({
      check_id: "site_url_not_set", check_number: 21, category: "configuration", severity: "info",
      object_ref: "site_url",
      title_ar: "رابط الموقع غير محدد في إعدادات الفاحص",
      title_en: "Site URL not set",
      detail_ar: "بدون رابط الموقع لا يقدر الفاحص يتحقق من ترويسات الأمان و HTTPS.",
      impact_ar: "فحوصات ترويسات الأمان لا تعمل في الفحص الدوري.",
      fix_kind: "manual",
      fix_steps_ar: "افتح إعدادات الفاحص واكتب رابط موقعك (يُملأ تلقائياً عند أول فحص يدوي).",
    }));
  }

  return { findings, probes };
}

async function applyFix(admin: SupabaseClient, findingRow: Record<string, any>, userId: string | null, via: "manual" | "auto") {
  const { data, error } = await admin.rpc("apply_security_fix", {
    _check_id: findingRow.check_id,
    _object_ref: findingRow.object_ref,
  });
  if (error) throw new Error(error.message);
  const result = data as { applied_sql: string; revert_sql: string | null };
  const now = new Date().toISOString();
  await admin.from("security_fix_log").insert({
    finding_id: findingRow.id,
    fingerprint: findingRow.fingerprint,
    check_id: findingRow.check_id,
    object_ref: findingRow.object_ref,
    title_ar: findingRow.title_ar,
    applied_sql: result.applied_sql,
    revert_sql: result.revert_sql,
    applied_by: userId,
    applied_via: via,
  });
  await admin.from("security_findings").update({ fixed_at: now }).eq("fingerprint", findingRow.fingerprint).is("fixed_at", null);
  return result;
}

async function sendAlerts(admin: SupabaseClient, settings: Record<string, any>, newFindings: Finding[], score: number) {
  const minRank = SEVERITY_RANK[(settings.alert_min_severity || "high") as Severity] ?? 3;
  const relevant = newFindings.filter((f) => SEVERITY_RANK[f.severity] >= minRank);
  if (relevant.length === 0) return;

  const hasCritical = relevant.some((f) => f.severity === "critical");
  const title = `${hasCritical ? "🚨" : "🛡️"} فاحص الأمان: ${relevant.length} مشكلة جديدة (التقييم ${score}/100)`;
  const label: Record<Severity, string> = { critical: "خطير جداً", high: "خطير", medium: "متوسط", low: "بسيط", info: "معلومة" };
  const text = [
    title,
    "",
    ...relevant.slice(0, 15).map((f, i) => `${i + 1}. [${label[f.severity]}] ${f.title_ar}\n   ${f.impact_ar ?? ""}`),
    "",
    "التفاصيل والإصلاح: لوحة الإدارة ← فاحص الأمان.",
  ].join("\n");

  if (settings.email_alerts) {
    const { data: adminRoles } = await admin.from("user_roles").select("user_id").eq("role", "admin");
    const ids = (adminRoles || []).map((r) => r.user_id);
    if (ids.length) {
      const { data: profiles } = await admin.from("profiles").select("email, is_active").in("user_id", ids);
      for (const p of profiles || []) {
        if (p.is_active && p.email) {
          const res = await sendEmail({ to: p.email, subject: title, text });
          if (!res.ok) console.error("security-scanner: email failed", res.error);
        }
      }
    }
  }

  if (settings.webhook_alerts) {
    const { data: hook } = await admin.from("app_secrets").select("value").eq("key", "alert_webhook_url").maybeSingle();
    if (hook?.value) {
      await fetch(hook.value, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, content: text.slice(0, 1900) }),
      }).catch((e) => console.error("security-scanner: webhook failed", e));
    }
  }

  await admin.rpc("notify_admins", {
    _type: "security_scan",
    _title: title,
    _body: relevant.slice(0, 3).map((f) => f.title_ar).join(" • "),
    _link: "/dashboard",
    _severity: hasCritical ? "critical" : "warning",
    _metadata: { count: relevant.length, score },
  });
}

async function runScan(
  admin: SupabaseClient,
  trigger: "manual" | "schedule",
  userId: string | null,
  originHint: string | null,
) {
  const { data: settings } = await admin.from("security_scan_settings").select("*").eq("id", 1).maybeSingle();
  const cfg = settings || { alert_min_severity: "high", email_alerts: true, webhook_alerts: true, auto_fix_enabled: false, site_url: null };

  let siteUrl: string | null = cfg.site_url || null;
  if (!siteUrl && originHint && /^https:\/\/[^/]+$/.test(originHint)) {
    siteUrl = originHint;
    await admin.from("security_scan_settings").update({ site_url: siteUrl }).eq("id", 1);
  }

  const { data: scan, error: scanErr } = await admin
    .from("security_scans")
    .insert({ triggered_by: trigger, triggered_by_user: userId, status: "running" })
    .select("id")
    .single();
  if (scanErr) throw scanErr;

  try {
    const { data: dbFindings, error: dbErr } = await admin.rpc("security_scan_db_checks");
    if (dbErr) throw dbErr;
    const live = await runLiveProbes(siteUrl);
    const all: Finding[] = [...((dbFindings as Finding[]) || []), ...live.findings];

    const { data: acks } = await admin.from("security_finding_acks").select("fingerprint");
    const ackSet = new Set((acks || []).map((a) => a.fingerprint));

    const { data: prevScan } = await admin
      .from("security_scans")
      .select("id")
      .eq("status", "completed")
      .neq("id", scan.id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    let prevSet: Set<string> | null = null;
    if (prevScan) {
      const { data: prev } = await admin.from("security_findings").select("fingerprint").eq("scan_id", prevScan.id).is("fixed_at", null);
      prevSet = new Set((prev || []).map((p) => p.fingerprint));
    }

    const rows = all.map((f) => ({
      scan_id: scan.id,
      fingerprint: f.fingerprint,
      check_id: f.check_id,
      check_number: f.check_number,
      category: f.category,
      severity: f.severity,
      object_ref: f.object_ref,
      title_ar: f.title_ar,
      title_en: f.title_en ?? null,
      detail_ar: f.detail_ar ?? null,
      impact_ar: f.impact_ar ?? null,
      fix_kind: f.fix_kind,
      fix_sql: f.fix_sql ?? null,
      fix_steps_ar: f.fix_steps_ar ?? null,
      evidence: f.evidence ?? {},
      acknowledged: ackSet.has(f.fingerprint),
      is_new: prevSet ? !prevSet.has(f.fingerprint) && !ackSet.has(f.fingerprint) : false,
    }));

    let inserted: Record<string, any>[] = [];
    for (let i = 0; i < rows.length; i += 200) {
      const { data, error } = await admin.from("security_findings").insert(rows.slice(i, i + 200)).select("*");
      if (error) throw error;
      inserted = inserted.concat(data || []);
    }

    let autoFixed = 0;
    if (trigger === "schedule" && cfg.auto_fix_enabled) {
      for (const row of inserted.filter((r) => r.fix_kind === "auto" && !r.acknowledged)) {
        try {
          await applyFix(admin, row, null, "auto");
          row.fixed_at = new Date().toISOString();
          autoFixed++;
        } catch (e) {
          console.error("security-scanner: auto-fix failed", row.fingerprint, e);
        }
      }
    }

    const open = inserted.filter((r) => !r.acknowledged && !r.fixed_at);
    const counts: Record<string, unknown> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const r of open) counts[r.severity] = (counts[r.severity] as number) + 1;
    counts.open = open.length;
    counts.acknowledged = inserted.filter((r) => r.acknowledged).length;
    counts.probes = live.probes;
    const score = Math.max(0, 100 - open.reduce((s, r) => s + SEVERITY_WEIGHT[r.severity as Severity], 0));
    const newFindings = inserted.filter((r) => r.is_new && !r.fixed_at) as Finding[];

    await admin.from("security_scans").update({
      status: "completed",
      finished_at: new Date().toISOString(),
      score,
      counts,
      new_findings: newFindings.length,
      auto_fixed: autoFixed,
    }).eq("id", scan.id);

    if (trigger === "schedule") {
      await sendAlerts(admin, cfg, newFindings, score).catch((e) => console.error("security-scanner: alerts failed", e));
    }

    return { scan_id: scan.id, score, counts, new_findings: newFindings.length, auto_fixed: autoFixed };
  } catch (e) {
    await admin.from("security_scans").update({
      status: "failed",
      finished_at: new Date().toISOString(),
      error_message: e instanceof Error ? e.message : String(e),
    }).eq("id", scan.id);
    throw e;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));

  try {
    if (body.cron === true) {
      const cronSecret = req.headers.get("x-cron-secret") || "";
      const { data: secretRow } = await admin.from("app_secrets").select("value").eq("key", "cron_shared_secret").maybeSingle();
      if (!cronSecret || !secretRow?.value || cronSecret !== secretRow.value) return json({ error: "Unauthorized" }, 401);

      const { data: settings } = await admin.from("security_scan_settings").select("*").eq("id", 1).maybeSingle();
      if (!settings?.scheduled_enabled) return json({ ok: true, skipped: "disabled" });
      const last = settings.last_scheduled_run_at ? new Date(settings.last_scheduled_run_at).getTime() : 0;
      const dueAt = last + settings.interval_hours * 3600_000 - 5 * 60_000;
      if (Date.now() < dueAt) return json({ ok: true, skipped: "not_due" });

      await admin.from("security_scan_settings").update({ last_scheduled_run_at: new Date().toISOString() }).eq("id", 1);
      const result = await runScan(admin, "schedule", null, null);
      return json({ ok: true, ...result });
    }

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: userData } = await userClient.auth.getUser();
    const user = userData?.user;
    if (!user) return json({ error: "Unauthorized" }, 401);

    // Checked through the caller's own session, so the server-side 2FA rule
    // in has_role applies here too.
    const { data: isAdmin } = await userClient.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "Forbidden" }, 403);

    const action = body.action || "run";

    if (action === "run") {
      const result = await runScan(admin, "manual", user.id, req.headers.get("origin"));
      return json({ ok: true, ...result });
    }

    if (action === "apply_fix") {
      if (typeof body.finding_id !== "string") return json({ error: "finding_id required" }, 400);
      const { data: row } = await admin.from("security_findings").select("*").eq("id", body.finding_id).maybeSingle();
      if (!row) return json({ error: "Finding not found" }, 404);
      if (row.fix_kind !== "auto") return json({ error: "هذه المشكلة لا تدعم الإصلاح التلقائي" }, 400);
      if (row.fixed_at) return json({ error: "تم إصلاحها مسبقاً" }, 400);
      try {
        const result = await applyFix(admin, row, user.id, "manual");
        return json({ ok: true, ...result });
      } catch (e) {
        console.error("security-scanner: apply_fix failed", e);
        return json({ error: "تعذر تطبيق الإصلاح. أعد الفحص للتأكد من الحالة الحالية." }, 409);
      }
    }

    if (action === "revert_fix") {
      if (typeof body.fix_log_id !== "string") return json({ error: "fix_log_id required" }, 400);
      const { data: log } = await admin.from("security_fix_log").select("*").eq("id", body.fix_log_id).maybeSingle();
      if (!log) return json({ error: "Fix not found" }, 404);
      if (log.reverted_at) return json({ error: "تم التراجع عنه مسبقاً" }, 400);
      if (!log.revert_sql) return json({ error: "هذا الإصلاح لا يمكن التراجع عنه" }, 400);
      const { error } = await admin.rpc("revert_security_fix", {
        _check_id: log.check_id,
        _object_ref: log.object_ref,
        _revert_sql: log.revert_sql,
      });
      if (error) {
        console.error("security-scanner: revert failed", error);
        return json({ error: "تعذر التراجع عن الإصلاح" }, 409);
      }
      await admin.from("security_fix_log").update({ reverted_at: new Date().toISOString(), reverted_by: user.id }).eq("id", log.id);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("security-scanner failed:", e);
    return json({ error: "فشل الفحص. راجع سجل الدوال في Supabase." }, 500);
  }
});
