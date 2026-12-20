import type { MetadataRoute } from "next";

import { isJobExpired, parisDate } from "@/lib/job-validity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { fetchSitemapTrainings } from "@/lib/training/public";

const BASE_URL = "https://wesafeapp.fr";

// Régénéré toutes les heures : nouvelles offres, formations et articles sans redéploiement.
export const revalidate = 3600;

const STATIC_ROUTES: {
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/tarifs", changeFrequency: "monthly", priority: 0.9 },
  { path: "/jobs", changeFrequency: "daily", priority: 0.9 },
  { path: "/formations", changeFrequency: "daily", priority: 0.9 },
  { path: "/blog", changeFrequency: "daily", priority: 0.7 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.5 },
  { path: "/a-propos", changeFrequency: "yearly", priority: 0.4 },
  { path: "/mentions-legales", changeFrequency: "yearly", priority: 0.2 },
  { path: "/politique-de-confidentialite", changeFrequency: "yearly", priority: 0.2 },
  { path: "/conditions-generales-d-utilisation", changeFrequency: "yearly", priority: 0.2 },
  { path: "/conditions-generales-de-vente", changeFrequency: "yearly", priority: 0.2 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${BASE_URL}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const [{ data: articles }, { data: jobs }, { trainings, centerIds }] = await Promise.all([
    supabase.from("articles").select("slug, published_at").eq("published", true),
    // is_listed : sans les Last Minute périmées (règle en base) ; les autres
    // offres expirées sont retirées plus bas (`isJobExpired`)
    supabase
      .from("jobs")
      .select("id, created_at, company_id, end_date, vacations")
      .eq("status", "published")
      .is("is_listed", true),
    fetchSitemapTrainings(),
  ]);

  const articleEntries: MetadataRoute.Sitemap = (articles ?? []).map((article) => ({
    url: `${BASE_URL}/blog/${article.slug}`,
    lastModified: article.published_at ? new Date(article.published_at) : undefined,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const today = parisDate();
  const liveJobs = (jobs ?? []).filter((job) => !isJobExpired(job, today));

  const jobEntries: MetadataRoute.Sitemap = liveJobs.map((job) => ({
    url: `${BASE_URL}/jobs/${job.id}`,
    lastModified: job.created_at ? new Date(job.created_at) : undefined,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  // Formations avec au moins une session ouverte, et les centres qui les proposent.
  const trainingEntries: MetadataRoute.Sitemap = trainings.map((training: { id: string; updated_at?: string }) => ({
    url: `${BASE_URL}/formations/${training.id}`,
    lastModified: training.updated_at ? new Date(training.updated_at) : undefined,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const centerEntries: MetadataRoute.Sitemap = centerIds.map((id: string) => ({
    url: `${BASE_URL}/centres/${id}`,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  // Entreprises qui ont au moins une offre publiée et encore valable.
  const companyIds = [...new Set(liveJobs.map((job) => job.company_id).filter(Boolean))];
  const companyEntries: MetadataRoute.Sitemap = companyIds.map((id) => ({
    url: `${BASE_URL}/entreprises/${id}`,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  return [...staticEntries, ...articleEntries, ...jobEntries, ...companyEntries, ...trainingEntries, ...centerEntries];
}
