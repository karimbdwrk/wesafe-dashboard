// Grille tarifaire publique (formules, prix HT, quotas, options), lue par l'app
// mobile. Source : src/lib/billing/plans.ts ; l'app garde une copie de secours
// (wesafe-app/constants/billingPlans.json, `npm run sync:plans`).
import { BILLING_GRID } from "@/lib/billing/plans";

export const dynamic = "force-static";

export function GET() {
  return Response.json(BILLING_GRID, {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
