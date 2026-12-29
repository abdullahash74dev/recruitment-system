import { useState } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";

export type ApplicantStatus =
  | "new" | "reviewing" | "phone_interview" | "in_person_interview"
  | "accepted" | "hired" | "rejected" | "withdrawn";

export interface Applicant {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  desired_position: string | null;
  preferred_city: string | null;
  status: ApplicantStatus;
  notes: string | null;
  created_at: string;
  gender: string | null;
  nationality: string | null;
  education_level: string | null;
  years_experience: string | null;
  current_salary: string | null;
  expected_salary: string | null;
  job_type: string | null;
  major: string | null;
  university: string | null;
  current_title: string | null;
  linkedin: string | null;
  arabic_level: string | null;
  english_level: string | null;
  available_date: string | null;
  birth_date: string | null;
  marital_status: string | null;
  has_transport: string | null;
  current_city: string | null;
  dependents: number | null;
  gpa: string | null;
  graduation_year: string | null;
  self_summary: string | null;
  current_tasks: string | null;
  other_experience: string | null;
  other_language: string | null;
  hear_about: string | null;
  currently_employed: string | null;
  currently_studying: string | null;
  current_study: string | null;
  resume_url: string | null;
  degree_url: string | null;
  experience_cert_url: string | null;
  training_certs_url: string | null;
  other_docs_url: string | null;
  is_archived: boolean;
  archived_at: string | null;
  source?: string | null;
  source_company?: string | null;
}

// What the dashboard keeps in memory for every applicant: the table, search,
// status and advanced filters, stats, analytics and duplicate matching only
// need these. Long free text and document links are fetched per applicant
// (detail dialog) or per selection (export, AI search, transfer, duplicate
// cleanup) through fetchApplicantsByIds, which keeps the 100k-row background
// load a fraction of its former size.
export const APPLICANT_LIST_COLUMNS = [
  "id", "full_name", "email", "phone", "desired_position", "preferred_city", "status", "notes", "created_at",
  "gender", "nationality", "education_level", "years_experience", "current_salary", "expected_salary",
  "job_type", "major", "university", "current_title", "arabic_level", "english_level", "marital_status",
  "has_transport", "current_city", "hear_about", "currently_employed", "is_archived", "archived_at",
  "source", "source_company",
] as const;

export type ApplicantListItem = Pick<Applicant, (typeof APPLICANT_LIST_COLUMNS)[number]>;

const LIST_SELECT = APPLICANT_LIST_COLUMNS.join(", ");

// Fetches complete applicant rows for a bounded set of ids, in the order given.
export async function fetchApplicantsByIds(
  ids: string[],
  columns = "*",
  onProgress?: (done: number, total: number) => void,
): Promise<Applicant[]> {
  const BATCH = 200; // keeps the id list inside PostgREST's URL limit
  const CONCURRENCY = 4;
  const unique = Array.from(new Set(ids));
  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += BATCH) batches.push(unique.slice(i, i + BATCH));
  const byId = new Map<string, Applicant>();
  let done = 0;
  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const results = await Promise.all(
      batches.slice(i, i + CONCURRENCY).map(async (batch) => {
        const { data, error } = await supabase.from("applicants").select(columns).in("id", batch);
        if (error) throw error;
        return (data ?? []) as unknown as Applicant[];
      }),
    );
    for (const rows of results) for (const row of rows) byId.set(row.id, row);
    done += results.reduce((n, _r, j) => n + batches[i + j].length, 0);
    onProgress?.(Math.min(done, unique.length), unique.length);
  }
  return ids.map((id) => byId.get(id)).filter((a): a is Applicant => !!a);
}

export interface ApplicantsLoadProgress {
  loaded: number;
  total: number;
}

const APPLICANTS_QUERY_KEY = queryKeys.applicants.list();

/**
 * Streams the full `applicants` table the same way the original `fetchApplicants`
 * did: an instant first page for paint, then the rest in concurrent, retried,
 * timed-out background pages. Each step pushes the latest merged array into the
 * query cache via `setQueryData` so subscribers re-render as data lands, while
 * `onProgress`/`onFirstPaint` drive the UI-only loading/progress state (which has
 * different semantics than the queryFn's own pending/resolved lifecycle).
 */
async function fetchApplicantsProgressive(
  queryClient: QueryClient,
  onProgress: (p: ApplicantsLoadProgress) => void,
  onFirstPaintDone: () => void,
  lang: "ar" | "en",
): Promise<ApplicantListItem[]> {
  const FIRST_BATCH = 200; // small enough to land almost instantly, regardless of table size
  const PAGE_SIZE = 1000;
  const CONCURRENCY = 6; // list rows are small; more parallel pages without saturating a mobile link
  const PAGE_TIMEOUT_MS = 20000; // a single stalled request on a flaky connection must not freeze the whole load forever
  const MAX_RETRIES = 2;

  // First paint: grab just enough rows for page 1 of the table + rough stats, with an exact total count.
  const { data: firstData, error: firstError, count } = await supabase
    .from("applicants")
    .select(LIST_SELECT, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(0, FIRST_BATCH - 1);
  if (firstError) {
    toast.error(firstError.message);
    onFirstPaintDone();
    throw firstError;
  }
  const total = count || 0;
  const first = (firstData || []) as unknown as ApplicantListItem[];
  queryClient.setQueryData(APPLICANTS_QUERY_KEY, first);
  onProgress({ loaded: first.length, total });
  onFirstPaintDone();
  if (total <= first.length) return first; // already have everything

  // Background: stream in the rest in parallel batches, merging as each batch lands.
  // Each page gets its own timeout + a couple of retries so one bad request (common on
  // mobile data) can't hang the whole background load indefinitely.
  const fetchPage = async (from: number, to: number): Promise<ApplicantListItem[]> => {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const result = await Promise.race([
          supabase.from("applicants").select(LIST_SELECT).order("created_at", { ascending: false }).range(from, to),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), PAGE_TIMEOUT_MS)),
        ]);
        if (result.error) throw result.error;
        return (result.data || []) as unknown as ApplicantListItem[];
      } catch (e) {
        if (attempt === MAX_RETRIES) {
          console.error(`Failed to load applicants range ${from}-${to} after ${MAX_RETRIES + 1} attempts`, e);
          return [];
        }
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); // backoff before retrying
      }
    }
    return [];
  };

  const remainingStart = first.length;
  const pageCount = Math.ceil((total - remainingStart) / PAGE_SIZE);
  const pages: ApplicantListItem[][] = new Array(pageCount);
  let loaded = first.length;
  let failedPages = 0;
  for (let start = 0; start < pageCount; start += CONCURRENCY) {
    const batch = Array.from({ length: Math.min(CONCURRENCY, pageCount - start) }, (_, i) => start + i);
    const results = await Promise.all(batch.map(p => {
      const from = remainingStart + p * PAGE_SIZE;
      return fetchPage(from, from + PAGE_SIZE - 1);
    }));
    for (let i = 0; i < results.length; i++) {
      pages[batch[i]] = results[i];
      loaded += results[i].length;
      if (results[i].length === 0) failedPages++;
    }
    const merged = [...first, ...pages.flat()];
    queryClient.setQueryData(APPLICANTS_QUERY_KEY, merged);
    onProgress({ loaded, total });
  }
  if (failedPages > 0) {
    onProgress({ loaded: total, total }); // stop showing "still loading" — we're done retrying
    toast.error(
      lang === "ar"
        ? `تعذّر تحميل بعض البيانات (${failedPages} صفحة) بسبب ضعف الاتصال — أعد تحميل الصفحة للمحاولة مجدداً`
        : `Some data (${failedPages} page${failedPages > 1 ? "s" : ""}) failed to load due to a weak connection — refresh to retry`
    );
  }
  return [...first, ...pages.flat()];
}

/**
 * Wraps the original progressive applicants loader in `useQuery`, persisted to
 * IndexedDB (see App.tsx). `staleTime: Infinity` is deliberate: at 100k+ rows a
 * background restale re-runs the full ~104-request progressive fetch, which is
 * exactly the "every dashboard open is slow" complaint this was causing when the
 * staleTime was 10 minutes. The cached table is trusted until an explicit
 * `refetch()` (manual refresh, or after an import completes) or a mutation
 * invalidates `queryKeys.applicants.all`. `gcTime` is set to a week (matching
 * the persister's `maxAge` in App.tsx) rather than the default/a day, so that
 * reopening the dashboard on the same device within that window reuses the
 * already-downloaded table instead of re-running the full ~104-request fetch.
 */
export function useApplicantsQuery(lang: "ar" | "en") {
  const queryClient = useQueryClient();
  const [loadProgress, setLoadProgress] = useState<ApplicantsLoadProgress>({ loaded: 0, total: 0 });

  const query = useQuery({
    queryKey: APPLICANTS_QUERY_KEY,
    queryFn: () => {
      setLoadProgress({ loaded: 0, total: 0 });
      return fetchApplicantsProgressive(queryClient, setLoadProgress, () => {}, lang);
    },
    staleTime: Infinity,
    gcTime: 7 * 24 * 60 * 60 * 1000,
  });

  const applicants = query.data ?? [];
  return {
    applicants,
    // Only block the UI when there is truly no data yet (cold start with an
    // empty/expired cache) — a query considered "stale" by a mutation elsewhere
    // must never re-show this gate while the previous full table is still valid.
    isLoading: applicants.length === 0 && (query.isLoading || query.isFetching),
    loadProgress,
    refetch: query.refetch,
  };
}

function patchApplicant(queryClient: QueryClient, id: string, patch: Partial<ApplicantListItem>) {
  queryClient.setQueryData<ApplicantListItem[]>(APPLICANTS_QUERY_KEY, (prev) =>
    (prev ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a))
  );
}

export function useUpdateApplicantStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ApplicantStatus }) => {
      const { error } = await supabase.from("applicants").update({ status }).eq("id", id);
      if (error) throw error;
      return { id, status };
    },
    onSuccess: ({ id, status }) => patchApplicant(queryClient, id, { status }),
  });
}

export function useUpdateApplicantNotesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
      const { error } = await supabase.from("applicants").update({ notes }).eq("id", id);
      if (error) throw error;
      return { id, notes };
    },
    onSuccess: ({ id, notes }) => patchApplicant(queryClient, id, { notes }),
  });
}

export function useArchiveApplicantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const archived_at = new Date().toISOString();
      const { error } = await supabase.from("applicants").update({ is_archived: true, archived_at }).eq("id", id);
      if (error) throw error;
      return { id, archived_at };
    },
    onSuccess: ({ id, archived_at }) => patchApplicant(queryClient, id, { is_archived: true, archived_at }),
  });
}

export function useRestoreApplicantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("applicants").update({ is_archived: false, archived_at: null }).eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: (id) => patchApplicant(queryClient, id, { is_archived: false, archived_at: null }),
  });
}

/** Full record for the applicant detail dialog (the list only holds APPLICANT_LIST_COLUMNS). */
export function useApplicantDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.applicants.all, "detail", id ?? ""],
    enabled: !!id,
    queryFn: async (): Promise<Applicant | null> => {
      const { data, error } = await supabase.from("applicants").select("*").eq("id", id!).maybeSingle();
      if (error) throw error;
      return (data as unknown as Applicant) ?? null;
    },
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export interface ApplicantStats {
  total: number;
  new: number;
  interview: number;
  hired: number;
}

/**
 * Headline counts straight from the database (one aggregate query), so the
 * stat cards are right immediately instead of waiting for the full list to
 * stream in.
 */
export function useApplicantStatsQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.applicants.all, "stats"],
    enabled,
    queryFn: async (): Promise<ApplicantStats | null> => {
      const { data, error } = await (supabase as unknown as {
        rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
      }).rpc("applicant_dashboard_stats");
      if (error) return null;
      return (data as ApplicantStats) ?? null;
    },
    staleTime: 60_000,
    meta: { persist: false },
  });
}
