// Copie la grille tarifaire (src/lib/billing/plans.ts) dans l'app mobile :
// wesafe-app/constants/billingPlans.json, copie de secours quand
// GET /api/billing/plans est injoignable. À relancer après chaque modification
// de la grille.  Usage : npm run sync:plans [-- --app ../wesafe-app]

import { BILLING_GRID } from "../src/lib/billing/plans.ts";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const i = process.argv.indexOf("--app");
const appDir = resolve(i > 0 ? process.argv[i + 1] : "../wesafe-app");
const target = resolve(appDir, "constants/billingPlans.json");

writeFileSync(target, `${JSON.stringify(BILLING_GRID, null, "\t")}\n`);
console.log(`Grille copiée dans ${target}`);
