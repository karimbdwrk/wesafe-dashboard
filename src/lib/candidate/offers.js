"use client";

/**
 * Offres côté candidat connecté : « Offres pour vous » (miroir de
 * wesafe-app/app/suggestions.jsx) et favoris (table wishlists, miroir de
 * wesafe-app/app/wishlist.jsx).
 *
 * Suggestions : métiers accessibles avec les cartes CNAPS et diplômes VÉRIFIÉS
 * (JOB_REQUIREMENTS : toutes les cartes, un diplôme suffit), offres publiées
 * hors Last Minute de la région du candidat, sponsorisées puis par formule.
 */
import { CNAPS_CARDS } from "@/constants/cnapscards";
import { JOB_REQUIREMENTS } from "@/constants/jobrequirements";
import { compareJobs } from "@/lib/company-plans";
import { isJobExpired, parisDate } from "@/lib/job-validity";
import { supabase } from "@/lib/supabase/supabaseClient";

const JOB_SELECT = "*, is_listed, companies(name, logo_url, subscription_status, company_status)";

/** Métiers (ids de CATEGORY) accessibles avec ces documents vérifiés. */
export function eligibleCategories(cnapsRows = [], diplomaRows = []) {
  const cnaps = new Set(
    cnapsRows.map((r) => CNAPS_CARDS[r.type?.toLowerCase()]?.acronym ?? r.type?.toUpperCase()).filter(Boolean),
  );
  const diplomas = new Set(diplomaRows.map((r) => r.type?.toUpperCase()).filter(Boolean));
  return Object.entries(JOB_REQUIREMENTS)
    .filter(
      ([, req]) =>
        (req.cnaps.length === 0 || req.cnaps.every((c) => cnaps.has(c.toUpperCase()))) &&
        (req.diplomas.length === 0 || req.diplomas.some((d) => diplomas.has(d.toUpperCase()))),
    )
    .map(([key]) => key);
}

/** @returns {Promise<{ categories: string[], regionCode: string|null, jobs: object[] }>} */
export async function fetchSuggestedOffers(candidateId) {
  const [{ data: profile }, { data: cnaps }, { data: diplomas }] = await Promise.all([
    supabase.from("profiles").select("region_code").eq("id", candidateId).maybeSingle(),
    supabase.from("user_cnaps_cards").select("type").eq("user_id", candidateId).eq("status", "verified"),
    supabase.from("user_diplomas").select("type").eq("user_id", candidateId).eq("status", "verified"),
  ]);
  const categories = eligibleCategories(cnaps ?? [], diplomas ?? []);
  const regionCode = profile?.region_code ? String(profile.region_code) : null;
  if (!categories.length) return { categories, regionCode, jobs: [] };

  let query = supabase
    .from("jobs")
    .select(JOB_SELECT)
    .eq("status", "published")
    .eq("isLastMinute", false)
    .in("category", categories)
    .order("created_at", { ascending: false })
    .limit(100);
  if (regionCode) query = query.eq("region_code", regionCode);
  const { data, error } = await query;
  if (error) throw error;
  const today = parisDate();
  const jobs = (data ?? []).filter((j) => j.is_listed !== false && !isJobExpired(j, today)).sort(compareJobs);
  return { categories, regionCode, jobs };
}

/** Offres en favori, la plus récemment ajoutée en haut. Les offres retirées sont signalées (`unavailable`). */
export async function fetchMyWishlist(candidateId) {
  const { data, error } = await supabase
    .from("wishlists")
    .select(`job_id, created_at, jobs(${JOB_SELECT})`)
    .eq("profile_id", candidateId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const today = parisDate();
  return (data ?? []).map((w) => ({
    jobId: w.job_id,
    job: w.jobs,
    savedAt: w.created_at,
    unavailable: !w.jobs || w.jobs.status !== "published" || w.jobs.is_listed === false || isJobExpired(w.jobs, today),
  }));
}

/** Jeton du QR code de présentation (30 s), Edge Function generate-qr-token de l'app. */
export async function generateQrToken() {
  const { data, error } = await supabase.functions.invoke("generate-qr-token");
  if (error || !data?.token) throw error ?? new Error("QR code indisponible.");
  return data.token;
}
