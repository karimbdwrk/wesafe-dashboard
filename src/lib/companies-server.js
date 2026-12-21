import { cache } from "react";

import { companyPath, idRange, isPublicCompany, parseEntityParam } from "@/lib/public-paths";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Fiches entreprise publiques, lues côté serveur (client anonyme) : entreprises
 * validées (company_status = active) seulement. Partagé par /entreprises,
 * /entreprises/[slug] et le sitemap.
 */

const COMPANY_SELECT =
  "id, name, description, logo_url, city, postcode, subscription_status, company_status, created_at, updated_at";

/**
 * Paramètre d'URL (slug lisible ou ancien uuid) → { company, path } ; `path`
 * est l'URL canonique : si elle diffère de l'URL demandée, la page redirige.
 * null : inconnue ou non validée.
 */
export const getPublicCompany = cache(async (param) => {
  const parsed = parseEntityParam(param);
  if (!parsed) return null;
  let query = supabase.from("companies").select(COMPANY_SELECT).eq("company_status", "active");
  query = parsed.uuid
    ? query.eq("id", parsed.uuid)
    : query.gte("id", idRange(parsed.short)[0]).lte("id", idRange(parsed.short)[1]);
  const { data, error } = await query.limit(5);
  if (error) {
    console.error("[entreprises] fiche :", error.message);
    return null;
  }
  // 8 caractères en commun (rarissime) : celle dont le slug correspond
  const rows = (data ?? []).filter(isPublicCompany);
  const company = rows.find((c) => companyPath(c) === `/entreprises/${param}`) ?? rows[0];
  return company ? { company, path: companyPath(company) } : null;
});

/** Entreprises validées (annuaire /entreprises, sitemap). */
export const getPublicCompanies = cache(async () => {
  const { data, error } = await supabase
    .from("companies")
    .select(COMPANY_SELECT)
    .eq("company_status", "active")
    .order("name");
  if (error) console.error("[entreprises] annuaire :", error.message);
  return data ?? [];
});
