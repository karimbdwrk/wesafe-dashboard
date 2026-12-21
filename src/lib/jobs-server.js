import { cache } from "react";

import { compareJobs } from "@/lib/company-plans";
import { isJobExpired, parisDate } from "@/lib/job-validity";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Offres publiques lues côté serveur (client anonyme : la RLS ne laisse voir
 * que les offres publiées d'entreprises actives). Partagé entre /jobs,
 * /jobs/[id], leurs métadonnées et le JSON-LD.
 */

// is_listed : champ calculé en base (Last Minute périmées), à demander explicitement
const JOB_SELECT = "*, is_listed, companies(name, logo_url, subscription_status, company_status)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Offres publiées et encore valables (Last Minute comprises, sans les offres
 * expirées : `isJobExpired`), dans l'ordre de l'app (sponsorisées, Premium, Standard+…).
 */
export const getPublishedJobs = cache(async () => {
  const { data, error } = await supabase
    .from("jobs")
    .select(JOB_SELECT)
    .eq("status", "published")
    .order("created_at", { ascending: false });
  if (error) console.error("[jobs] liste des offres :", error.message);
  const today = parisDate();
  return (data ?? []).filter((job) => !isJobExpired(job, today)).sort(compareJobs);
});

/** Une offre publiée, ou null (inexistante, brouillon, archivée). Peut être expirée : `isJobExpired`. */
export const getPublicJob = cache(async (id) => {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const { data, error } = await supabase
    .from("jobs")
    .select(JOB_SELECT)
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();
  if (error) console.error("[jobs] offre :", error.message);
  return data ?? null;
});
