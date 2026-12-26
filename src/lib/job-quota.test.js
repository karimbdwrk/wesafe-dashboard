import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/supabaseClient", () => ({ supabase: {} }));

const { jobQuotaFrom } = await import("./job-quota");

describe("quota d'offres renvoyé par la base", () => {
  const now = Date.parse("2026-12-26T10:00:00Z");

  it("illimité quand max_jobs est null", () => {
    expect(jobQuotaFrom({ plan: "premium", max_jobs: null, used: 42, next_free_at: null }, now)).toMatchObject({
      limit: Infinity,
      used: 42,
      reached: false,
      daysUntilSlot: null,
    });
  });

  it("compte les jours avant la prochaine place", () => {
    const q = jobQuotaFrom({ plan: "standard", max_jobs: 3, used: 3, next_free_at: "2026-12-28T09:00:00Z" }, now);
    expect(q).toMatchObject({ limit: 3, used: 3, reached: true, daysUntilSlot: 2 });
  });

  it("n'est pas atteint sous la limite", () => {
    expect(jobQuotaFrom({ plan: "standard_plus", max_jobs: 10, used: 4, next_free_at: null }, now).reached).toBe(false);
  });
});
