import { cache } from "react";

import { compareJobs } from "@/lib/company-plans";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Offres publiques lues côté serveur (client anonyme : la RLS ne laisse voir
 * que les offres publiées d'entreprises actives). Partagé entre /jobs,
 * /jobs/[id], leurs métadonnées et le JSON-LD.
 */

const JOB_SELECT = "*, companies(name, logo_url, subscription_status)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Toutes les offres publiées, Last Minute comprises, dans l'ordre de l'app (sponsorisées, Premium, Standard+…). */
export const getPublishedJobs = cache(async () => {
  const { data, error } = await supabase
    .from("jobs")
    .select(JOB_SELECT)
    .eq("status", "published")
    .order("created_at", { ascending: false });
  if (error) console.error("[jobs] liste des offres :", error.message);
  return (data ?? []).sort(compareJobs);
});

/** Une offre publiée, ou null (inexistante, brouillon, archivée). */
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
