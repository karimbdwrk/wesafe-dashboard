// Vérifie que la table plan_limits de Supabase (quotas appliqués en base)
// correspond à la grille du site (src/lib/billing/plans.ts).
// Lecture publique avec la clé anon du .env. Usage : npm run check:plans

import { planLimitRows } from "../src/lib/billing/plan-limits.ts";
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY manquants.");
  process.exit(2);
}

const res = await fetch(`${url}/rest/v1/plan_limits?select=*`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` },
});
if (!res.ok) {
  console.error(`plan_limits illisible (${res.status}) : migration 20270204090000_plan_limits appliquée ?`);
  process.exit(1);
}
const db: Record<string, unknown>[] = await res.json();

const fields = [
  "account_type",
  "max_jobs_30d",
  "max_active_sessions",
  "max_trainers",
  "max_trainer_offers_30d",
  "monthly_last_minute_credits",
] as const;
const errors: string[] = [];
for (const expected of planLimitRows()) {
  const row = db.find((r) => r.plan_key === expected.plan_key);
  if (!row) {
    errors.push(`${expected.plan_key} : absente de plan_limits`);
    continue;
  }
  for (const f of fields) {
    if (row[f] !== expected[f]) errors.push(`${expected.plan_key}.${f} : base ${row[f]} ≠ grille ${expected[f]}`);
  }
}
for (const r of db) {
  if (!planLimitRows().some((e) => e.plan_key === r.plan_key)) errors.push(`${r.plan_key} : inconnue de la grille`);
}

if (errors.length) {
  console.error(`plan_limits diffère de la grille :\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`plan_limits conforme à la grille (${db.length} formules).`);
