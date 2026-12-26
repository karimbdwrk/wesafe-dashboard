import { ht, ttcOf } from "@/lib/billing/format";
import {
  CENTER_PLAN_KEYS,
  CENTER_PLANS,
  COMPANY_PLAN_KEYS,
  COMPANY_PLANS,
  LAST_MINUTE,
  SPONSORSHIP,
} from "@/lib/billing/plans";
import { getPublishedArticles } from "@/lib/blog-server";
import { SITE_URL } from "@/lib/seo/jsonld";

/**
 * /llms.txt (format llmstxt.org) : présentation de WeSafe pour les moteurs
 * de réponse et assistants IA, avec les pages clés et chaque article du blog.
 * Régénéré toutes les heures, comme le sitemap.
 */
export const revalidate = 3600;

const PAGES = [
  [
    "Accueil",
    "/",
    "Présentation de WeSafe pour les candidats, les entreprises de sécurité et les centres de formation.",
  ],
  [
    "Offres d'emploi",
    "/jobs",
    "Offres en CDI, en CDD et missions Last Minute d'agents de sécurité dans toute la France.",
  ],
  [
    "Formations",
    "/formations",
    "Formations en sécurité privée (TFP APS, SSIAP, SST, MAC…) proposées par des centres vérifiés.",
  ],
  [
    "Tarifs",
    "/tarifs",
    "Formules et prix pour les entreprises de sécurité et les centres de formation ; gratuit pour les candidats.",
  ],
  [
    "Blog",
    "/blog",
    "Articles sur les métiers, la carte professionnelle CNAPS, le SSIAP, les salaires et le recrutement.",
  ],
  ["À propos", "/a-propos", "Qui édite WeSafe et pourquoi la plateforme est pensée pour la sécurité privée."],
  ["Contact", "/contact", "Écrire à l'équipe WeSafe ou la joindre par e-mail et par téléphone."],
] as const;

/** Tarifs tirés de la grille (src/lib/billing/plans.ts) : prix HT, TTC calculé. */
const price = (p: { monthlyHT: number; yearlyHT: number }) =>
  p.monthlyHT ? `${ht(p.monthlyHT)}/mois (${ttcOf(p.monthlyHT)}) ou ${ht(p.yearlyHT)}/an` : "gratuit";
const quota = (n: number | null, label: string) => (n == null ? `${label} illimitées` : `${n} ${label}`);
const PRICING = [
  ...COMPANY_PLAN_KEYS.map((k) => {
    const p = COMPANY_PLANS[k];
    const extras = [
      p.maxJobs30d == null ? "offres illimitées" : `${p.maxJobs30d} offres sur 30 jours`,
      p.monthlyLastMinuteCredits && `${p.monthlyLastMinuteCredits} crédits Last Minute par mois`,
      p.contracts && "contrats générés et signés",
    ].filter(Boolean);
    return `- Entreprise ${p.label} : ${price(p)} — ${extras.join(", ")}.`;
  }),
  ...CENTER_PLAN_KEYS.map((k) => {
    const p = CENTER_PLANS[k];
    return `- Centre de formation ${p.label} : ${price(p)} — ${quota(p.maxActiveSessions, "sessions actives")}, réservations illimitées.`;
  }),
  `- Crédits Last Minute : ${ht(LAST_MINUTE.unitHT)} l'unité ou ${ht(LAST_MINUTE.pack.priceHT)} les ${LAST_MINUTE.pack.credits}, valables ${LAST_MINUTE.purchaseValidityMonths} mois.`,
  `- Sponsoring d'une annonce : à partir de ${ht(Math.min(...Object.values(SPONSORSHIP).map((s) => s.priceHT)))}.`,
  "- Badge vérifié pour toute entreprise ou tout centre validé par l'équipe, quelle que soit la formule. Prix hors taxes, TVA 20 % en sus. Gratuit pour les candidats.",
];

const line = (title: string, path: string, description: string) =>
  `- [${title}](${SITE_URL}${path === "/" ? "" : path}): ${description.replace(/\s+/g, " ").trim()}`;

export async function GET() {
  const articles: { slug: string; title: string; excerpt?: string | null }[] = await getPublishedArticles();

  const body = [
    "# WeSafe",
    "",
    "> WeSafe (WeSafe Recruitment) est la plateforme française de recrutement et de formation dédiée à la sécurité privée.",
    "> Les agents y trouvent des offres d'emploi, des missions Last Minute et des formations ; les entreprises de sécurité y recrutent des profils vérifiés (carte professionnelle CNAPS, diplômes) et signent leurs contrats en ligne.",
    "> Les centres de formation y publient leurs sessions. L'application est gratuite pour les candidats, sur iOS et Android ; le site est édité par AIZEN SECURITY.",
    "",
    "## Pages principales",
    "",
    ...PAGES.map(([title, path, description]) => line(title, path, description)),
    "",
    "## Tarifs",
    "",
    ...PRICING,
    "",
    "## Articles du blog",
    "",
    ...articles.map((a) => line(a.title.trim(), `/blog/${a.slug}`, a.excerpt || a.title)),
    "",
  ].join("\n");

  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
