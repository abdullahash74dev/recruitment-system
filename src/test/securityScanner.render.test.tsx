// Renders the real SecurityScanner dashboard tab against canned Supabase
// responses and drives the one-click fix, the 25-check grid, the
// copy-audit-command button and the settings panel through the DOM.
import { useState } from "react";
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SecurityScanner from "@/components/Dashboard/SecurityScanner";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { MemoryRouter } from "react-router-dom";

const SCAN_ID = "scan-1";

const FINDINGS = [
  {
    id: "f1", scan_id: SCAN_ID, fingerprint: "definer_function_exposed:restore_from_backup(jsonb,text)",
    check_id: "definer_function_exposed", check_number: 8, category: "database", severity: "high",
    object_ref: "restore_from_backup(jsonb,text)", title_ar: "دالة بصلاحيات مرتفعة متاحة من المتصفح: restore_from_backup",
    title_en: null, detail_ar: "تفاصيل", impact_ar: "شخص يستدعي الدالة مباشرة", fix_kind: "auto",
    fix_sql: "REVOKE EXECUTE ON FUNCTION public.restore_from_backup(jsonb,text) FROM PUBLIC, anon, authenticated;",
    fix_steps_ar: "يسحب الصلاحية", evidence: {}, is_new: true, acknowledged: false, fixed_at: null,
  },
  {
    id: "f2", scan_id: SCAN_ID, fingerprint: "public_signup_enabled:auth.disable_signup",
    check_id: "public_signup_enabled", check_number: 8, category: "accounts", severity: "medium",
    object_ref: "auth.disable_signup", title_ar: "التسجيل العام مفتوح في Supabase Auth",
    title_en: null, detail_ar: null, impact_ar: "المهاجم ينشئ حساباً", fix_kind: "manual",
    fix_sql: null, fix_steps_ar: "أطفئ التسجيل", evidence: {}, is_new: false, acknowledged: false, fixed_at: null,
  },
];

const TABLES: Record<string, unknown> = {
  security_scan_settings: {
    id: 1, scheduled_enabled: true, interval_hours: 24, alert_min_severity: "high", email_alerts: true,
    webhook_alerts: true, auto_fix_enabled: false, site_url: "https://example.com", last_scheduled_run_at: null,
  },
  security_scans: [{
    id: SCAN_ID, started_at: "2026-12-08T10:00:00Z", finished_at: "2026-12-08T10:00:05Z", triggered_by: "manual",
    status: "completed", score: 86, counts: { open: 2 }, new_findings: 1, auto_fixed: 0, error_message: null,
  }],
  security_findings: FINDINGS,
  security_fix_log: [],
  security_finding_acks: [],
  security_code_audit_items: [
    { id: "c19", check_number: 19, status: "fail", severity: "high", title_ar: "الرصيد يُخصم بقيمة مقروءة مسبقاً", location: "supabase/functions/reveal-candidate/index.ts:162", impact_ar: null, fix_ar: "خصم ذري", audited_at: "2026-12-08" },
  ],
};

function makeQueryBuilder(table: string) {
  const value = TABLES[table];
  const builder: Record<string, unknown> = {
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve({ data: value ?? null, error: null }).then(resolve, reject),
    maybeSingle: () => Promise.resolve({ data: value ?? null, error: null }),
  };
  for (const m of ["select", "order", "limit", "eq", "update", "delete", "upsert"]) builder[m] = () => builder;
  return builder;
}

const invoke = vi.fn(() => Promise.resolve({ data: { ok: true, score: 90, applied_sql: "x" }, error: null }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => makeQueryBuilder(table),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: "u1" } } }) },
    functions: { invoke: (...args: unknown[]) => invoke(...(args as [])) },
  },
}));

vi.mock("@/hooks/useSiteSettings", () => ({
  fetchSiteSettings: () => Promise.resolve({}),
}));

beforeAll(() => {
  // @ts-expect-error - jsdom stub
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  // @ts-expect-error - jsdom stub
  window.HTMLElement.prototype.scrollIntoView = () => {};
  // @ts-expect-error - jsdom stub
  window.HTMLElement.prototype.releasePointerCapture = () => {};
  if (!("ResizeObserver" in window)) {
    // @ts-expect-error - jsdom stub
    window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
});

afterEach(() => {
  cleanup();
  invoke.mockClear();
});

function Harness() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ThemeProvider>
          <LanguageProvider>
            <SecurityScanner />
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("SecurityScanner tab", () => {
  it("shows the score and findings, and applies a one-click fix through the edge function", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(await screen.findByText("86")).toBeInTheDocument();
    expect(await screen.findByText(/restore_from_backup$/)).toBeInTheDocument();
    expect(screen.getByText("التسجيل العام مفتوح في Supabase Auth")).toBeInTheDocument();
    expect(screen.getByText("جديد")).toBeInTheDocument();

    // Only the auto-fixable finding offers the one-click fix.
    const fixButtons = screen.getAllByRole("button", { name: /إصلاح بضغطة/ });
    expect(fixButtons).toHaveLength(1);
    await user.click(fixButtons[0]);

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/REVOKE EXECUTE ON FUNCTION public.restore_from_backup/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "طبّق الإصلاح" }));

    expect(invoke).toHaveBeenCalledWith("security-scanner", { body: { action: "apply_fix", finding_id: "f1" } });
  });

  it("runs a scan and copies the 25-check code audit command", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Harness />);

    await screen.findByText("86");
    await user.click(screen.getByRole("button", { name: /افحص الآن/ }));
    expect(invoke).toHaveBeenCalledWith("security-scanner", { body: { action: "run" } });

    await user.click(screen.getByRole("button", { name: /نسخ أمر فحص الكود/ }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(String((writeText.mock.calls[0] as unknown[])[0])).toContain("الفحوصات الـ25");
  });

  it("shows live and code-audit results in the 25-check grid, and the schedule settings", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await screen.findByText("86");

    await user.click(screen.getByRole("tab", { name: /الفحوصات الـ25/ }));
    const rows = await screen.findAllByRole("row");
    expect(rows).toHaveLength(26);
    const check8 = rows.find((r) => within(r).queryByText("حماية مسارات الأدمن"))!;
    expect(within(check8).getByText("خطير")).toBeInTheDocument();
    const check19 = rows.find((r) => within(r).queryByText("الحسابات المالية"))!;
    expect(within(check19).getByText(/الرصيد يُخصم/)).toBeInTheDocument();
    const check15 = rows.find((r) => within(r).queryByText("استعلامات قاعدة البيانات"))!;
    expect(within(check15).getByText("سليم ✓")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /الإعدادات/ }));
    expect(await screen.findByText("يومياً")).toBeInTheDocument();
    expect(screen.getByDisplayValue("https://example.com")).toBeInTheDocument();
  });
});
