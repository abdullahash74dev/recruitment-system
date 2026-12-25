import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ShieldCheck, ShieldAlert, RefreshCw, Copy, Wrench, EyeOff, Eye, Undo2, Clock, Settings, ListChecks, History, Sparkles,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  type ScanSeverity, type SecurityFinding, type SecurityScanSettings, type CodeAuditItem,
  useSecuritySettingsQuery, useSecurityScansQuery, useSecurityFindingsQuery, useSecurityFixLogQuery,
  useCodeAuditItemsQuery, useSecurityAcksQuery, useRunSecurityScanMutation, useApplySecurityFixMutation, useRevertSecurityFixMutation,
  useAcknowledgeFindingMutation, useSaveSecuritySettingsMutation, useUpdateCodeAuditItemMutation,
} from "@/hooks/queries/useSecurityScanner";
import { SECURITY_AUDIT_PROMPT, SECURITY_CHECK_NAMES, SECURITY_CHECK_COUNT, LIVE_COVERED_CHECKS } from "@/lib/securityAuditPrompt";

const SEVERITY_ORDER: ScanSeverity[] = ["critical", "high", "medium", "low", "info"];
const SEVERITY_LABEL: Record<ScanSeverity, string> = {
  critical: "خطير جداً", high: "خطير", medium: "متوسط", low: "بسيط", info: "معلومة",
};
const SEVERITY_STYLE: Record<ScanSeverity, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-destructive/15 text-destructive",
  medium: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  low: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  info: "bg-muted text-muted-foreground",
};
const CODE_STATUS_LABEL: Record<CodeAuditItem["status"], string> = {
  pass: "سليم ✓", fail: "ثغرة ✕", fixed: "أُصلحت ✓", na: "لا ينطبق", unverified: "ما قدرت أتحقق",
};
const INTERVALS = [1, 3, 6, 12, 24, 48, 72, 168, 336, 720];

function intervalLabel(h: number) {
  if (h < 24) return `كل ${h} ساعة`;
  if (h === 24) return "يومياً";
  if (h === 168) return "أسبوعياً";
  if (h === 720) return "شهرياً";
  return `كل ${h / 24} أيام`;
}

function formatDate(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleString("ar-SA", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`تم نسخ ${label}`);
  } catch {
    toast.error("تعذر النسخ — حدّد النص وانسخه يدوياً");
  }
}

function scoreColor(score: number | null | undefined) {
  if (score == null) return "text-muted-foreground";
  if (score >= 90) return "text-emerald-600";
  if (score >= 70) return "text-amber-600";
  return "text-destructive";
}

function FindingCard({
  f, onFix, onAck,
}: { f: SecurityFinding; onFix: (f: SecurityFinding) => void; onAck: (f: SecurityFinding) => void }) {
  return (
    <Card className={f.severity === "critical" ? "border-destructive/60" : undefined}>
      <CardContent className="p-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={SEVERITY_STYLE[f.severity]}>{SEVERITY_LABEL[f.severity]}</Badge>
          {f.check_number && <Badge variant="outline">فحص {f.check_number}</Badge>}
          {f.is_new && <Badge className="bg-primary/15 text-primary">جديد</Badge>}
          {f.fixed_at && <Badge className="bg-emerald-500/15 text-emerald-700">تم الإصلاح</Badge>}
          <span className="font-semibold">{f.title_ar}</span>
        </div>
        {f.detail_ar && <p className="text-sm text-muted-foreground">{f.detail_ar}</p>}
        {f.impact_ar && (
          <p className="text-sm"><span className="font-medium">وش ممكن يصير: </span>{f.impact_ar}</p>
        )}
        {f.object_ref && (
          <p className="text-xs text-muted-foreground">
            الموضع: <code className="bg-muted px-1 rounded" dir="ltr">{f.object_ref}</code>
          </p>
        )}
        {f.fix_steps_ar && <p className="text-sm"><span className="font-medium">الإصلاح: </span>{f.fix_steps_ar}</p>}
        {f.fix_sql && (
          <pre className="text-xs bg-muted rounded p-2 overflow-x-auto whitespace-pre-wrap" dir="ltr">{f.fix_sql}</pre>
        )}
        {!f.fixed_at && (
          <div className="flex flex-wrap gap-2 pt-1">
            {f.fix_kind === "auto" && !f.acknowledged && (
              <Button size="sm" className="gap-1" onClick={() => onFix(f)}>
                <Wrench className="w-4 h-4" /> إصلاح بضغطة
              </Button>
            )}
            {f.fix_sql && (
              <Button size="sm" variant="outline" className="gap-1" onClick={() => copyText(f.fix_sql!, "أمر الإصلاح")}>
                <Copy className="w-4 h-4" /> نسخ أمر الإصلاح
              </Button>
            )}
            <Button size="sm" variant="ghost" className="gap-1" onClick={() => onAck(f)}>
              {f.acknowledged ? <><Eye className="w-4 h-4" /> إعادة للمتابعة</> : <><EyeOff className="w-4 h-4" /> مقصود (تجاهل)</>}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SettingsPanel({ settings }: { settings: SecurityScanSettings }) {
  const save = useSaveSecuritySettingsMutation();
  const [draft, setDraft] = useState<SecurityScanSettings>(settings);
  useEffect(() => setDraft(settings), [settings]);
  const set = <K extends keyof SecurityScanSettings>(k: K, v: SecurityScanSettings[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const nextRun = settings.last_scheduled_run_at
    ? new Date(new Date(settings.last_scheduled_run_at).getTime() + settings.interval_hours * 3600_000).toISOString()
    : null;

  const submit = () => {
    const site = draft.site_url?.trim() || null;
    if (site && !/^https:\/\/[^\s/]+$/.test(site)) {
      toast.error("رابط الموقع لازم يبدأ بـ https:// وبدون مسار، مثل https://example.com");
      return;
    }
    save.mutate({
      scheduled_enabled: draft.scheduled_enabled,
      interval_hours: draft.interval_hours,
      alert_min_severity: draft.alert_min_severity,
      email_alerts: draft.email_alerts,
      webhook_alerts: draft.webhook_alerts,
      auto_fix_enabled: draft.auto_fix_enabled,
      site_url: site,
    });
  };

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">إعدادات الفحص الدوري والتنبيهات</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>الفحص الدوري التلقائي</Label>
            <p className="text-xs text-muted-foreground">
              آخر فحص مجدول: {formatDate(settings.last_scheduled_run_at)}
              {settings.scheduled_enabled && nextRun ? ` • القادم تقريباً: ${formatDate(nextRun)}` : ""}
            </p>
          </div>
          <Switch checked={draft.scheduled_enabled} onCheckedChange={(v) => set("scheduled_enabled", v)} />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label>تكرار الفحص</Label>
            <Select value={String(draft.interval_hours)} onValueChange={(v) => set("interval_hours", Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {INTERVALS.map((h) => <SelectItem key={h} value={String(h)}>{intervalLabel(h)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>نبّهني عن المشاكل الجديدة من مستوى</Label>
            <Select value={draft.alert_min_severity} onValueChange={(v) => set("alert_min_severity", v as SecurityScanSettings["alert_min_severity"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="critical">خطير جداً فقط</SelectItem>
                <SelectItem value="high">خطير فأعلى</SelectItem>
                <SelectItem value="medium">متوسط فأعلى</SelectItem>
                <SelectItem value="low">كل المشاكل</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <Label>تنبيه بالإيميل لكل المدراء</Label>
          <Switch checked={draft.email_alerts} onCheckedChange={(v) => set("email_alerts", v)} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>تنبيه في Slack / Discord</Label>
            <p className="text-xs text-muted-foreground">يستخدم رابط التنبيهات نفسه المضبوط للنسخ الاحتياطي (alert_webhook_url).</p>
          </div>
          <Switch checked={draft.webhook_alerts} onCheckedChange={(v) => set("webhook_alerts", v)} />
        </div>
        <div className="flex items-center justify-between gap-4 rounded-md border border-amber-500/40 p-3">
          <div>
            <Label>الإصلاح التلقائي أثناء الفحص الدوري</Label>
            <p className="text-xs text-muted-foreground">
              يطبّق فقط الإصلاحات الآمنة المعلَّمة "إصلاح بضغطة" (سحب صلاحيات دوال داخلية، إغلاق مستودع حساس، تجديد مفتاح المهام)، وكل إصلاح يُسجَّل ويمكن التراجع عنه.
            </p>
          </div>
          <Switch checked={draft.auto_fix_enabled} onCheckedChange={(v) => set("auto_fix_enabled", v)} />
        </div>
        <div className="space-y-1">
          <Label>رابط الموقع (لفحص ترويسات الأمان و HTTPS)</Label>
          <Input dir="ltr" placeholder="https://example.com" value={draft.site_url ?? ""} onChange={(e) => set("site_url", e.target.value)} />
        </div>
        <Button onClick={submit} disabled={save.isPending}>حفظ الإعدادات</Button>
      </CardContent>
    </Card>
  );
}

export default function SecurityScanner() {
  const { dir } = useLanguage();
  const settings = useSecuritySettingsQuery();
  const scans = useSecurityScansQuery();
  const latestCompleted = useMemo(() => scans.data?.find((s) => s.status === "completed"), [scans.data]);
  const latest = scans.data?.[0];
  const findings = useSecurityFindingsQuery(latestCompleted?.id);
  const fixLog = useSecurityFixLogQuery();
  const codeAudit = useCodeAuditItemsQuery();
  const acks = useSecurityAcksQuery();

  const run = useRunSecurityScanMutation();
  const applyFix = useApplySecurityFixMutation();
  const revertFix = useRevertSecurityFixMutation();
  const ack = useAcknowledgeFindingMutation();
  const updateCode = useUpdateCodeAuditItemMutation();

  const [fixTarget, setFixTarget] = useState<SecurityFinding | null>(null);
  const [ackTarget, setAckTarget] = useState<SecurityFinding | null>(null);
  const [ackNote, setAckNote] = useState("");
  const [view, setView] = useState<"open" | "acknowledged" | "fixed">("open");

  const all = useMemo(
    () => (findings.data ?? []).map((f) => (acks.data ? { ...f, acknowledged: acks.data.has(f.fingerprint) } : f)),
    [findings.data, acks.data],
  );
  const sorted = [...all].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const open = sorted.filter((f) => !f.acknowledged && !f.fixed_at);
  const acknowledged = sorted.filter((f) => f.acknowledged && !f.fixed_at);
  const fixed = sorted.filter((f) => f.fixed_at);
  const shown = view === "open" ? open : view === "acknowledged" ? acknowledged : fixed;

  const liveByCheck = useMemo(() => {
    const map = new Map<number, ScanSeverity>();
    for (const f of open) {
      if (!f.check_number) continue;
      const cur = map.get(f.check_number);
      if (!cur || SEVERITY_ORDER.indexOf(f.severity) < SEVERITY_ORDER.indexOf(cur)) map.set(f.check_number, f.severity);
    }
    return map;
  }, [open]);

  const codeByCheck = useMemo(() => {
    const map = new Map<number, CodeAuditItem>();
    for (const item of codeAudit.data ?? []) map.set(item.check_number, item);
    return map;
  }, [codeAudit.data]);

  const score = latestCompleted?.score;

  return (
    <div className="space-y-4" dir={dir}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <ShieldCheck className="w-5 h-5" /> فاحص الأمان
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="gap-1" onClick={() => copyText(SECURITY_AUDIT_PROMPT, "أمر الفحص الشامل")}>
            <Sparkles className="w-4 h-4" /> نسخ أمر الفحص الشامل ({SECURITY_CHECK_COUNT} فحص)
          </Button>
          <Button size="sm" className="gap-1" onClick={() => run.mutate()} disabled={run.isPending}>
            <RefreshCw className={`w-4 h-4 ${run.isPending ? "animate-spin" : ""}`} />
            {run.isPending ? "جاري الفحص..." : "افحص الآن"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="md:col-span-1">
          <CardContent className="p-4 text-center space-y-1">
            <p className="text-sm text-muted-foreground">تقييم الأمان</p>
            <p className={`text-5xl font-bold ${scoreColor(score)}`}>{score ?? "—"}</p>
            <p className="text-xs text-muted-foreground">من 100</p>
          </CardContent>
        </Card>
        <Card className="md:col-span-3">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {SEVERITY_ORDER.filter((s) => s !== "info").map((s) => (
                <Badge key={s} className={SEVERITY_STYLE[s]}>
                  {SEVERITY_LABEL[s]}: {open.filter((f) => f.severity === s).length}
                </Badge>
              ))}
              <Badge variant="outline">متجاهَلة: {acknowledged.length}</Badge>
              <Badge variant="outline">أُصلحت: {fixed.length}</Badge>
            </div>
            <p className="text-sm text-muted-foreground flex items-center gap-1">
              <Clock className="w-4 h-4" />
              آخر فحص: {formatDate(latestCompleted?.finished_at)}
              {latestCompleted ? ` (${latestCompleted.triggered_by === "schedule" ? "دوري" : "يدوي"})` : ""}
              {latest?.status === "failed" ? ` • آخر محاولة فشلت: ${latest.error_message ?? ""}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              الفاحص يقرأ الحالة الفعلية لقاعدة البيانات والإعدادات، ويحاول قراءة البيانات الحساسة كزائر مجهول للتأكد أنها محجوبة.
              الثغرات اللي ما تظهر إلا في الكود تجدها في تبويب "الفحوصات الـ{SECURITY_CHECK_COUNT}" من آخر فحص للكود.
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="findings">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="findings" className="gap-1"><ShieldAlert className="w-4 h-4" /> النتائج</TabsTrigger>
          <TabsTrigger value="checks" className="gap-1"><ListChecks className="w-4 h-4" /> الفحوصات الـ{SECURITY_CHECK_COUNT}</TabsTrigger>
          <TabsTrigger value="fixes" className="gap-1"><Wrench className="w-4 h-4" /> سجل الإصلاحات</TabsTrigger>
          <TabsTrigger value="history" className="gap-1"><History className="w-4 h-4" /> سجل الفحوصات</TabsTrigger>
          <TabsTrigger value="settings" className="gap-1"><Settings className="w-4 h-4" /> الإعدادات</TabsTrigger>
        </TabsList>

        <TabsContent value="findings" className="space-y-3 mt-4">
          {!latestCompleted ? (
            <Card><CardContent className="p-8 text-center space-y-3">
              <p className="text-muted-foreground">ما فيه فحص سابق. اضغط "افحص الآن" لأول فحص.</p>
            </CardContent></Card>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant={view === "open" ? "default" : "outline"} onClick={() => setView("open")}>مفتوحة ({open.length})</Button>
                <Button size="sm" variant={view === "acknowledged" ? "default" : "outline"} onClick={() => setView("acknowledged")}>مقصودة ({acknowledged.length})</Button>
                <Button size="sm" variant={view === "fixed" ? "default" : "outline"} onClick={() => setView("fixed")}>أُصلحت ({fixed.length})</Button>
              </div>
              {shown.length === 0 ? (
                <Card><CardContent className="p-8 text-center text-muted-foreground">
                  {view === "open" ? "لا توجد مشاكل مفتوحة في آخر فحص 👍" : "لا شيء هنا."}
                </CardContent></Card>
              ) : (
                shown.map((f) => (
                  <FindingCard key={f.id} f={f} onFix={setFixTarget} onAck={(x) => { setAckTarget(x); setAckNote(""); }} />
                ))
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="checks" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>الفحص</TableHead>
                    <TableHead>الفحص الحي</TableHead>
                    <TableHead>آخر فحص للكود</TableHead>
                    <TableHead>تفاصيل الكود</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: SECURITY_CHECK_COUNT }, (_, i) => i + 1).map((n) => {
                    const live = liveByCheck.get(n);
                    const code = codeByCheck.get(n);
                    return (
                      <TableRow key={n}>
                        <TableCell>{n}</TableCell>
                        <TableCell className="font-medium whitespace-nowrap">{SECURITY_CHECK_NAMES[n]}</TableCell>
                        <TableCell>
                          {!latestCompleted ? "—" : live ? (
                            <Badge className={SEVERITY_STYLE[live]}>{SEVERITY_LABEL[live]}</Badge>
                          ) : LIVE_COVERED_CHECKS.has(n) ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700">سليم ✓</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">من الكود فقط</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {code ? (
                            <Select
                              value={code.status}
                              onValueChange={(v) => updateCode.mutate({ id: code.id, status: v as CodeAuditItem["status"] })}
                            >
                              <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {(Object.keys(CODE_STATUS_LABEL) as CodeAuditItem["status"][]).map((s) => (
                                  <SelectItem key={s} value={s}>{CODE_STATUS_LABEL[s]}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-xs max-w-md">
                          {code && (
                            <div className="space-y-1">
                              <p>{code.title_ar}</p>
                              {code.location && <code className="bg-muted px-1 rounded" dir="ltr">{code.location}</code>}
                              {code.status === "fail" && code.fix_ar && <p className="text-muted-foreground">الإصلاح: {code.fix_ar}</p>}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground mt-2">
            لتحديث نتائج الكود: اضغط "نسخ أمر الفحص الشامل" والصقه في مساعد برمجة يفتح على كود المشروع، ثم حدّث حالة كل فحص هنا بعد الإصلاح.
          </p>
        </TabsContent>

        <TabsContent value="fixes" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>التاريخ</TableHead>
                    <TableHead>المشكلة</TableHead>
                    <TableHead>الطريقة</TableHead>
                    <TableHead>الأمر المطبَّق</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(fixLog.data ?? []).length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">لا توجد إصلاحات بعد</TableCell></TableRow>
                  ) : (fixLog.data ?? []).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="whitespace-nowrap text-xs">{formatDate(l.applied_at)}</TableCell>
                      <TableCell className="text-sm">{l.title_ar}</TableCell>
                      <TableCell>{l.applied_via === "auto" ? "تلقائي" : "يدوي"}</TableCell>
                      <TableCell><code className="text-xs" dir="ltr">{l.applied_sql}</code></TableCell>
                      <TableCell>
                        {l.reverted_at ? (
                          <span className="text-xs text-muted-foreground">تم التراجع</span>
                        ) : l.revert_sql ? (
                          <Button size="sm" variant="ghost" className="gap-1" disabled={revertFix.isPending} onClick={() => revertFix.mutate(l.id)}>
                            <Undo2 className="w-4 h-4" /> تراجع
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>التاريخ</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>الحالة</TableHead>
                    <TableHead>التقييم</TableHead>
                    <TableHead>مفتوحة</TableHead>
                    <TableHead>جديدة</TableHead>
                    <TableHead>إصلاح تلقائي</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(scans.data ?? []).map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="whitespace-nowrap text-xs">{formatDate(s.started_at)}</TableCell>
                      <TableCell>{s.triggered_by === "schedule" ? "دوري" : "يدوي"}</TableCell>
                      <TableCell>{s.status === "completed" ? "مكتمل" : s.status === "running" ? "جارٍ" : "فشل"}</TableCell>
                      <TableCell className={`font-semibold ${scoreColor(s.score)}`}>{s.score ?? "—"}</TableCell>
                      <TableCell>{s.counts?.open ?? "—"}</TableCell>
                      <TableCell>{s.new_findings}</TableCell>
                      <TableCell>{s.auto_fixed}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-4">
          {settings.data ? <SettingsPanel settings={settings.data} /> : (
            <p className="text-sm text-muted-foreground">جاري التحميل...</p>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!fixTarget} onOpenChange={(o) => !o && setFixTarget(null)}>
        <AlertDialogContent dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle>تطبيق الإصلاح؟</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>{fixTarget?.title_ar}</p>
                {fixTarget?.fix_steps_ar && <p>{fixTarget.fix_steps_ar}</p>}
                {fixTarget?.fix_sql && (
                  <pre className="text-xs bg-muted rounded p-2 whitespace-pre-wrap" dir="ltr">{fixTarget.fix_sql}</pre>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (fixTarget) applyFix.mutate(fixTarget.id, { onSuccess: () => run.mutate() });
                setFixTarget(null);
              }}
            >
              طبّق الإصلاح
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!ackTarget} onOpenChange={(o) => !o && setAckTarget(null)}>
        <AlertDialogContent dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle>{ackTarget?.acknowledged ? "إعادة المشكلة للمتابعة؟" : "تعليم المشكلة كمقصودة؟"}</AlertDialogTitle>
            <AlertDialogDescription>
              {ackTarget?.acknowledged
                ? "ستعود تظهر ضمن المشاكل المفتوحة وتدخل في التقييم والتنبيهات."
                : "لن تظهر ضمن المشاكل المفتوحة ولن ترسل تنبيهاً في الفحوصات القادمة. اكتب السبب ليعرفه باقي الفريق."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!ackTarget?.acknowledged && (
            <Textarea placeholder="مثال: الجدول عام عن قصد لأنه يعرض إعدادات الموقع" value={ackNote} onChange={(e) => setAckNote(e.target.value)} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (ackTarget) ack.mutate({ finding: ackTarget, note: ackNote, acknowledged: !ackTarget.acknowledged });
                setAckTarget(null);
              }}
            >
              تأكيد
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
