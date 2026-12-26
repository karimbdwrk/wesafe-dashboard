import { describe, expect, it } from "vitest";

import {
  canGenerateContracts,
  canMessageCandidates,
  canUseDirectory,
  compareJobs,
  hasPaidPlan,
  hasPrioritySupport,
  hasVerifiedBadge,
  JOB_LIMITS,
  jobLimit,
} from "./company-plans";

describe("règles des formules entreprises", () => {
  it("garde les quotas d'offres", () => {
    expect(JOB_LIMITS).toEqual({ standard: 3, standard_plus: 10, premium: Infinity });
    expect(jobLimit(null)).toBe(3);
  });

  it("garde les droits de chaque formule", () => {
    const rights = (s) => [
      hasPaidPlan(s),
      canMessageCandidates(s),
      canUseDirectory(s),
      hasPrioritySupport(s),
      canGenerateContracts(s),
    ];
    expect(rights("standard")).toEqual([false, false, false, false, false]);
    expect(rights("standard_plus")).toEqual([true, true, true, true, false]);
    expect(rights("premium")).toEqual([true, true, true, true, true]);
  });

  it("donne le badge vérifié à toute entreprise validée, quelle que soit sa formule", () => {
    expect(hasVerifiedBadge({ company_status: "active", subscription_status: "standard" })).toBe(true);
    expect(hasVerifiedBadge({ company_status: "pending", subscription_status: "premium" })).toBe(false);
    expect(hasVerifiedBadge(null)).toBe(false);
  });

  it("trie : sponsorisées, puis Premium, Standard+, Standard, puis les plus récentes", () => {
    const job = (id, plan, created, sponsored = false) => ({
      id,
      created_at: created,
      sponsorship_date: sponsored ? "2999-01-01" : null,
      companies: { subscription_status: plan },
    });
    const jobs = [
      job("std", "standard", "2026-12-20"),
      job("plus", "standard_plus", "2026-12-01"),
      job("prem-old", "premium", "2026-11-01"),
      job("prem-new", "premium", "2026-12-10"),
      job("sponso", "standard", "2026-10-01", true),
    ];
    expect([...jobs].sort(compareJobs).map((j) => j.id)).toEqual(["sponso", "prem-new", "prem-old", "plus", "std"]);
  });
});
