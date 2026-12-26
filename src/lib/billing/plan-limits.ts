// Lignes attendues dans la table plan_limits (quotas appliqués en base),
// déduites de la grille. Comparées à la base par `npm run check:plans` et
// aux valeurs de la migration par plans.test.ts.
import { CENTER_PLAN_KEYS, CENTER_PLANS, COMPANY_PLAN_KEYS, COMPANY_PLANS } from "./plans.ts";

export interface PlanLimitRow {
  plan_key: string;
  account_type: "company" | "center";
  max_jobs_30d: number | null;
  max_active_sessions: number | null;
  max_trainers: number | null;
  max_trainer_offers_30d: number | null;
  monthly_last_minute_credits: number;
}

export const planLimitRows = (): PlanLimitRow[] => [
  ...COMPANY_PLAN_KEYS.map((k) => ({
    plan_key: k,
    account_type: "company" as const,
    max_jobs_30d: COMPANY_PLANS[k].maxJobs30d,
    max_active_sessions: null,
    max_trainers: null,
    max_trainer_offers_30d: null,
    monthly_last_minute_credits: COMPANY_PLANS[k].monthlyLastMinuteCredits,
  })),
  ...CENTER_PLAN_KEYS.map((k) => ({
    plan_key: k,
    account_type: "center" as const,
    max_jobs_30d: null,
    max_active_sessions: CENTER_PLANS[k].maxActiveSessions,
    max_trainers: CENTER_PLANS[k].maxTrainers,
    max_trainer_offers_30d: CENTER_PLANS[k].maxTrainerOffers30d,
    monthly_last_minute_credits: 0,
  })),
];
