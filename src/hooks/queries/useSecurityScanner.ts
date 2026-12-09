import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";

export type ScanSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface SecurityScanSettings {
  id: number;
  scheduled_enabled: boolean;
  interval_hours: number;
  alert_min_severity: Exclude<ScanSeverity, "info">;
  email_alerts: boolean;
  webhook_alerts: boolean;
  auto_fix_enabled: boolean;
  site_url: string | null;
  last_scheduled_run_at: string | null;
}

export interface SecurityScan {
  id: string;
  started_at: string;
  finished_at: string | null;
  triggered_by: "manual" | "schedule";
  status: "running" | "completed" | "failed";
  score: number | null;
  counts: Record<string, number> & { probes?: Record<string, unknown> };
  new_findings: number;
  auto_fixed: number;
  error_message: string | null;
}

export interface SecurityFinding {
  id: string;
  scan_id: string;
  fingerprint: string;
  check_id: string;
  check_number: number | null;
  category: string;
  severity: ScanSeverity;
  object_ref: string | null;
  title_ar: string;
  title_en: string | null;
  detail_ar: string | null;
  impact_ar: string | null;
  fix_kind: "auto" | "manual" | "none";
  fix_sql: string | null;
  fix_steps_ar: string | null;
  evidence: Record<string, unknown>;
  is_new: boolean;
  acknowledged: boolean;
  fixed_at: string | null;
}

export interface SecurityFixLogRow {
  id: string;
  check_id: string;
  object_ref: string | null;
  title_ar: string | null;
  applied_sql: string;
  revert_sql: string | null;
  applied_via: "manual" | "auto";
  applied_at: string;
  reverted_at: string | null;
}

export interface CodeAuditItem {
  id: string;
  check_number: number;
  status: "pass" | "fail" | "na" | "unverified" | "fixed";
  severity: Exclude<ScanSeverity, "info"> | null;
  title_ar: string;
  location: string | null;
  impact_ar: string | null;
  fix_ar: string | null;
  audited_at: string;
}

// The security tables are not in the generated Database types yet.
const db = supabase as unknown as {
  from: (table: string) => any;
};

async function invokeScanner<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("security-scanner", { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const detail = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(detail?.error || error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export function useSecuritySettingsQuery() {
  return useQuery({
    queryKey: queryKeys.securityScanner.settings(),
    queryFn: async (): Promise<SecurityScanSettings | null> => {
      const { data, error } = await db.from("security_scan_settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data;
    },
    meta: { persist: false },
  });
}

export function useSecurityScansQuery() {
  return useQuery({
    queryKey: queryKeys.securityScanner.scans(),
    queryFn: async (): Promise<SecurityScan[]> => {
      const { data, error } = await db
        .from("security_scans")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
    meta: { persist: false },
  });
}

export function useSecurityFindingsQuery(scanId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.securityScanner.findings(scanId ?? ""),
    enabled: !!scanId,
    queryFn: async (): Promise<SecurityFinding[]> => {
      const { data, error } = await db.from("security_findings").select("*").eq("scan_id", scanId);
      if (error) throw error;
      return data ?? [];
    },
    meta: { persist: false },
  });
}

export function useSecurityFixLogQuery() {
  return useQuery({
    queryKey: queryKeys.securityScanner.fixLog(),
    queryFn: async (): Promise<SecurityFixLogRow[]> => {
      const { data, error } = await db
        .from("security_fix_log")
        .select("*")
        .order("applied_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    meta: { persist: false },
  });
}

export function useCodeAuditItemsQuery() {
  return useQuery({
    queryKey: queryKeys.securityScanner.codeAudit(),
    queryFn: async (): Promise<CodeAuditItem[]> => {
      const { data, error } = await db
        .from("security_code_audit_items")
        .select("*")
        .order("check_number", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    meta: { persist: false },
  });
}

export function useSecurityAcksQuery() {
  return useQuery({
    queryKey: [...queryKeys.securityScanner.all, "acks"],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await db.from("security_finding_acks").select("fingerprint");
      if (error) throw error;
      return new Set((data ?? []).map((r: { fingerprint: string }) => r.fingerprint));
    },
    meta: { persist: false },
  });
}

function useInvalidateScanner() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.securityScanner.all });
}

export function useRunSecurityScanMutation() {
  const invalidate = useInvalidateScanner();
  return useMutation({
    mutationFn: () => invokeScanner<{ score: number; new_findings: number }>({ action: "run" }),
    onSuccess: (r) => {
      invalidate();
      toast.success(`اكتمل الفحص — التقييم ${r.score}/100`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useApplySecurityFixMutation() {
  const invalidate = useInvalidateScanner();
  return useMutation({
    mutationFn: (findingId: string) => invokeScanner<{ applied_sql: string }>({ action: "apply_fix", finding_id: findingId }),
    onSuccess: () => {
      invalidate();
      toast.success("تم تطبيق الإصلاح. أعد الفحص للتأكد.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRevertSecurityFixMutation() {
  const invalidate = useInvalidateScanner();
  return useMutation({
    mutationFn: (fixLogId: string) => invokeScanner({ action: "revert_fix", fix_log_id: fixLogId }),
    onSuccess: () => {
      invalidate();
      toast.success("تم التراجع عن الإصلاح");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAcknowledgeFindingMutation() {
  const invalidate = useInvalidateScanner();
  return useMutation({
    mutationFn: async ({ finding, note, acknowledged }: { finding: SecurityFinding; note?: string; acknowledged: boolean }) => {
      if (acknowledged) {
        const { data: userData } = await supabase.auth.getUser();
        const { error } = await db.from("security_finding_acks").upsert({
          fingerprint: finding.fingerprint,
          note: note || null,
          acknowledged_by: userData.user?.id ?? null,
          acknowledged_at: new Date().toISOString(),
        });
        if (error) throw error;
      } else {
        const { error } = await db.from("security_finding_acks").delete().eq("fingerprint", finding.fingerprint);
        if (error) throw error;
      }
    },
    onSuccess: (_d, v) => {
      invalidate();
      toast.success(v.acknowledged ? "سُجّلت كمقصودة" : "أُعيدت للمتابعة");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSaveSecuritySettingsMutation() {
  const invalidate = useInvalidateScanner();
  return useMutation({
    mutationFn: async (patch: Partial<SecurityScanSettings>) => {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await db
        .from("security_scan_settings")
        .update({ ...patch, updated_at: new Date().toISOString(), updated_by: userData.user?.id ?? null })
        .eq("id", 1);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("تم حفظ إعدادات الفاحص");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCodeAuditItemMutation() {
  const invalidate = useInvalidateScanner();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: CodeAuditItem["status"] }) => {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await db
        .from("security_code_audit_items")
        .update({ status, updated_at: new Date().toISOString(), updated_by: userData.user?.id ?? null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });
}
