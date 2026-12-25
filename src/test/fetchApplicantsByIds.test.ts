import { describe, it, expect, vi } from "vitest";

const calls: string[][] = [];
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: (_col: string, ids: string[]) => {
          calls.push(ids);
          // Return rows in reverse to prove the helper restores the caller's order.
          return Promise.resolve({ data: [...ids].reverse().map((id) => ({ id, self_summary: `s-${id}` })), error: null });
        },
      }),
    }),
  },
}));

import { fetchApplicantsByIds, APPLICANT_LIST_COLUMNS } from "@/hooks/queries/useApplicants";

describe("fetchApplicantsByIds", () => {
  it("batches ids, keeps the caller's order and drops duplicates", async () => {
    const ids = Array.from({ length: 450 }, (_, i) => `id-${i}`);
    const rows = await fetchApplicantsByIds([...ids, "id-0"]);
    expect(calls.map((c) => c.length)).toEqual([200, 200, 50]);
    expect(rows.slice(0, 3).map((r) => r.id)).toEqual(["id-0", "id-1", "id-2"]);
    expect(rows).toHaveLength(451);
    expect(rows[5].self_summary).toBe("s-id-5");
  });

  it("keeps long text and document links out of the in-memory list", () => {
    for (const heavy of ["self_summary", "current_tasks", "other_experience", "resume_url", "degree_url", "linkedin"]) {
      expect(APPLICANT_LIST_COLUMNS as readonly string[]).not.toContain(heavy);
    }
  });
});
