import { describe, expect, it } from "vitest";

import { planLimitRows } from "./plan-limits.ts";
import {
  BILLING_GRID,
  CENTER_PLANS,
  COMPANY_PLANS,
  centerPlan,
  companyPlan,
  LAST_MINUTE,
  SPONSORSHIP,
  ttc,
  yearlyFreeMonths,
} from "./plans.ts";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("grille tarifaire", () => {
  it("calcule le TTC à 20 % au centime", () => {
    expect(ttc(39)).toBe(46.8);
    expect(ttc(79)).toBe(94.8);
    expect(ttc(29)).toBe(34.8);
    expect(ttc(59)).toBe(70.8);
    expect(ttc(LAST_MINUTE.unitHT)).toBe(7.2);
    expect(ttc(LAST_MINUTE.pack.priceHT)).toBe(60);
  });

  it("passe le sponsoring en HT aux mêmes montants", () => {
    expect([SPONSORSHIP["1w"].priceHT, SPONSORSHIP["2w"].priceHT, SPONSORSHIP["1m"].priceHT]).toEqual([
      9.99, 17.99, 29.99,
    ]);
    expect(ttc(SPONSORSHIP["1w"].priceHT)).toBe(11.99);
    expect(ttc(SPONSORSHIP["2w"].priceHT)).toBe(21.59);
    expect(ttc(SPONSORSHIP["1m"].priceHT)).toBe(35.99);
  });

  it("applique la nouvelle grille HT", () => {
    expect([COMPANY_PLANS.standard_plus.monthlyHT, COMPANY_PLANS.standard_plus.yearlyHT]).toEqual([39, 390]);
    expect([COMPANY_PLANS.premium.monthlyHT, COMPANY_PLANS.premium.yearlyHT]).toEqual([79, 790]);
    expect([CENTER_PLANS.center_plus.monthlyHT, CENTER_PLANS.center_plus.yearlyHT]).toEqual([29, 290]);
    expect([CENTER_PLANS.center_premium.monthlyHT, CENTER_PLANS.center_premium.yearlyHT]).toEqual([59, 590]);
    expect(LAST_MINUTE).toMatchObject({ unitHT: 6, pack: { credits: 10, priceHT: 50 }, purchaseValidityMonths: 12 });
  });

  it("offre 2 mois sur l'annuel de chaque formule payante", () => {
    for (const plan of [...BILLING_GRID.companyPlans, ...BILLING_GRID.centerPlans].filter((p) => p.monthlyHT)) {
      expect(plan.yearlyHT).toBe(plan.monthlyHT * 10);
      expect(yearlyFreeMonths(plan)).toBe(2);
    }
  });

  it("garde les quotas et donne 5 crédits mensuels au seul Premium", () => {
    expect(BILLING_GRID.companyPlans.map((p) => p.maxJobs30d)).toEqual([3, 10, null]);
    expect(BILLING_GRID.companyPlans.map((p) => p.monthlyLastMinuteCredits)).toEqual([0, 0, 5]);
    expect(BILLING_GRID.centerPlans.map((p) => [p.maxActiveSessions, p.maxTrainers, p.maxTrainerOffers30d])).toEqual([
      [3, 3, 3],
      [15, 15, 10],
      [null, null, null],
    ]);
    expect(companyPlan("premium").popular).toBe(true);
    expect(companyPlan("standard_plus").popular).toBe(false);
  });

  it("retombe sur Standard pour une formule inconnue ou absente", () => {
    expect(companyPlan(null).key).toBe("standard");
    expect(companyPlan("inconnue").key).toBe("standard");
    expect(centerPlan(undefined).key).toBe("center_standard");
  });

  it("est sérialisable pour l'app (aucune fonction)", () => {
    expect(JSON.parse(JSON.stringify(BILLING_GRID))).toEqual(BILLING_GRID);
  });
});

// Valeurs de la migration plan_limits de l'app (dépôt voisin, si présent)
const migrations = resolve(__dirname, "../../../../wesafe-app/supabase/migrations");
const migration = existsSync(migrations) && readdirSync(migrations).find((f) => f.endsWith("_plan_limits.sql"));

describe.skipIf(!migration)("migration plan_limits", () => {
  it("contient les mêmes quotas que la grille", () => {
    const sql = readFileSync(resolve(migrations, migration as string), "utf8");
    const values = sql.slice(sql.indexOf("values"), sql.indexOf("on conflict (plan_key)"));
    const rows = [...values.matchAll(/\('([a-z_]+)',\s*'([a-z]+)',\s*([^)]*)\)/g)].map(([, key, type, rest]) => {
      const [jobs, sessions, trainers, offers, credits] = rest.split(",").map((v) => v.trim());
      const num = (v: string) => (v === "null" ? null : Number(v));
      return {
        plan_key: key,
        account_type: type,
        max_jobs_30d: num(jobs),
        max_active_sessions: num(sessions),
        max_trainers: num(trainers),
        max_trainer_offers_30d: num(offers),
        monthly_last_minute_credits: Number(credits),
      };
    });
    expect(rows).toEqual(planLimitRows());
  });
});
