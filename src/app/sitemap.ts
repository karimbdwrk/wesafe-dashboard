import type { MetadataRoute } from "next";

import { liveLandings } from "@/lib/job-landings";
import { isJobExpired, parisDate } from "@/lib/job-validity";
import { centerPath, companyPath } from "@/lib/public-paths";
import { hasRealDescription } from "@/lib/seo/text";
import { supabase } from "@/lib/supabase/supabaseClient";
import { fetchPublicCategories, fetchSitemapTrainings } from "@/lib/training/public";
import { liveTrainingLandings } from "@/lib/training-landings";

const BASE_URL = "https://wesafeapp.fr";

// Régénéré toutes les heures : nouvelles offres, formations et articles sans redéploiement.
export const revalidate = 3600;

/**
 * Pages fixes. `updated` = date du dernier changement de CONTENU de la page
 * (pas d'une retouche technique) : à mettre à jour à la main quand le texte
 * change, sinon Google apprend à ignorer les lastmod du site.
 * /jobs, /formations et /blog prennent la date de leur élément le plus récent.
 */
const STATIC_ROUTES: {
  path: string;
  updated: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}[] = [
  { path: "/", updated: "2026-12-17", changeFrequency: "weekly", priority: 1 },
  { path: "/tarifs", updated: "2026-12-18", changeFrequency: "monthly", priority: 0.9 },
  { path: "/jobs", updated: "2026-12-20", changeFrequency: "daily", priority: 0.9 },
  { path: "/formations", updated: "2026-12-19", changeFrequency: "daily", priority: 0.9 },
  { path: "/blog", updated: "2026-12-20", changeFrequency: "daily", priority: 0.7 },
  { path: "/contact", updated: "2026-12-12", changeFrequency: "yearly", priority: 0.5 },
  { path: "/a-propos", updated: "2026-12-19", changeFrequency: "yearly", priority: 0.4 },
  { path: "/mentions-legales", updated: "2026-12-21", changeFrequency: "yearly", priority: 0.2 },
  { path: "/politique-de-confidentialite", updated: "2026-12-21", changeFrequency: "yearly", priority: 0.2 },
  { path: "/conditions-generales-d-utilisation", updated: "2026-12-18", changeFrequency: "yearly", priority: 0.2 },
  { path: "/conditions-generales-de-vente", updated: "2026-12-18", changeFrequency: "yearly", priority: 0.2 },
];

type Dated = { updated_at?: string | null; created_at?: string | null };

const dateOf = (row: Dated) => new Date(row.updated_at ?? row.created_at ?? Date.now());

/** Date la plus récente d'une liste (ou la date de repli). */
const latest = (dates: Date[], fallback: string) => dates.reduce((max, d) => (d > max ? d : max), new Date(fallback));

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ data: articles }, { data: jobs }, { trainings }, { data: companies }, { data: centers }, categories] =
    await Promise.all([
      supabase.from("articles").select("slug, published_at, created_at").eq("published", true),
      // is_listed : sans les Last Minute périmées (règle en base) ; les autres
      // offres expirées sont retirées plus bas (`isJobExpired`)
      supabase
        .from("jobs")
        .select("id, created_at, updated_at, company_id, end_date, vacations, category, region")
        .eq("status", "published")
        .is("is_listed", true),
      fetchSitemapTrainings(),
      supabase.from("companies").select("id, name, description, company_status, created_at, updated_at"),
      supabase
        .from("training_centers")
        .select("id, name, description, created_at, updated_at")
        .eq("status", "verified"),
      fetchPublicCategories(),
    ]);

  const today = parisDate();
  const liveJobs = (jobs ?? []).filter((job) => !isJobExpired(job, today));

  const articleEntries: MetadataRoute.Sitemap = (articles ?? []).map((article) => ({
    url: `${BASE_URL}/blog/${article.slug}`,
    // Pas de date de modification sur les articles : date de publication
    lastModified: new Date(article.published_at ?? article.created_at),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const jobEntries: MetadataRoute.Sitemap = liveJobs.map((job) => ({
    url: `${BASE_URL}/jobs/${job.id}`,
    lastModified: dateOf(job),
    changeFrequency: "daily",
    priority: 0.8,
  }));

  // Formations avec au moins une session ouverte
  const trainingEntries: MetadataRoute.Sitemap = trainings.map((training: Dated & { id: string }) => ({
    url: `${BASE_URL}/formations/${training.id}`,
    lastModified: dateOf(training),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  // Entreprises et centres vérifiés, seulement avec une vraie présentation :
  // sans elle, la fiche est en noindex et n'a rien à faire dans le sitemap.
  const lastJobOf = (companyId: string) => liveJobs.filter((j) => j.company_id === companyId).map(dateOf);
  const companyEntries: MetadataRoute.Sitemap = (companies ?? [])
    // « active » = entreprise validée (les comptes en attente restent visibles par lien, hors sitemap)
    .filter((c) => c.company_status === "active" && hasRealDescription(c.description))
    .map((c) => ({
      url: `${BASE_URL}${companyPath(c)}`,
      lastModified: latest([dateOf(c), ...lastJobOf(c.id)], "2026-01-01"),
      changeFrequency: "weekly",
      priority: 0.6,
    }));

  const centerEntries: MetadataRoute.Sitemap = (centers ?? [])
    .filter((c) => hasRealDescription(c.description))
    .map((c) => ({
      url: `${BASE_URL}${centerPath(c)}`,
      lastModified: dateOf(c),
      changeFrequency: "weekly",
      priority: 0.6,
    }));

  // Annuaires : entreprises validées et centres vérifiés (pages indexées dès qu'elles ont une fiche)
  const activeCompanies = (companies ?? []).filter((c) => c.company_status === "active");
  const hubEntries = [
    activeCompanies.length > 0 && {
      url: `${BASE_URL}/entreprises`,
      lastModified: latest([...activeCompanies.map(dateOf), ...liveJobs.map(dateOf)], "2026-12-21"),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    },
    (centers ?? []).length > 0 && {
      url: `${BASE_URL}/centres`,
      lastModified: latest([...(centers ?? []).map(dateOf), ...trainings.map(dateOf)], "2026-12-21"),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    },
  ].filter((e) => e !== false) as MetadataRoute.Sitemap;

  // Pages d'atterrissage /offres/… ayant au moins une offre (sans offre : noindex, hors sitemap)
  const landingEntries: MetadataRoute.Sitemap = liveLandings(liveJobs).map((page) => ({
    url: `${BASE_URL}${page.path}`,
    lastModified: latest(page.jobs.map(dateOf), "2026-12-21"),
    changeFrequency: "daily",
    priority: page.metier && page.region ? 0.6 : 0.7,
  }));

  // Pages d'atterrissage /formation/… ayant au moins une session ouverte
  const trainingLandingEntries: MetadataRoute.Sitemap = liveTrainingLandings(trainings, categories).map((page) => ({
    url: `${BASE_URL}${page.path}`,
    lastModified: latest(page.trainings.map(dateOf), "2026-12-21"),
    changeFrequency: "weekly",
    priority: page.type && page.department ? 0.6 : 0.7,
  }));

  // Listes : date de leur élément le plus récent
  const listDates: Record<string, Date[]> = {
    "/jobs": liveJobs.map(dateOf),
    "/formations": trainings.map(dateOf),
    "/blog": articleEntries.map((a) => a.lastModified) as Date[],
  };
  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${BASE_URL}${route.path}`,
    lastModified: latest(listDates[route.path] ?? [], route.updated),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  return [
    ...staticEntries,
    ...hubEntries,
    ...landingEntries,
    ...trainingLandingEntries,
    ...articleEntries,
    ...jobEntries,
    ...companyEntries,
    ...trainingEntries,
    ...centerEntries,
  ];
}
