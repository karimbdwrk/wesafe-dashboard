/**
 * Catalogue public des formations (pages /formations et /centres, sitemap).
 * Miroir de wesafe-app/utils/publicTrainings.js : formations publiées ET
 * publiables (colonne calculée is_publishable, règle appliquée en base),
 * avec au moins une session ouverte à la réservation. Les centres Premium
 * passent en tête, puis tri par prochaine session.
 *
 * Utilisable côté serveur : client anonyme, aucune dépendance navigateur.
 */

import { centerPath, idRange, parseEntityParam } from "@/lib/public-paths";
import { SITE_URL } from "@/lib/seo/jsonld";
import { supabase } from "@/lib/supabase/supabaseClient";

export const PUBLIC_SITE_URL = SITE_URL;

const SESSION_COLUMNS =
  "id, start_date, end_date, capacity, seats_taken, status, registration_deadline, schedule_details";

const CARD_SELECT = `id, title, category_code, price_cents, funding_options, location_type, city, postcode, department_code, duration_hours, center_id, training_centers(id, name, city, status, subscription_status), training_sessions(${SESSION_COLUMNS})`;

const DETAIL_SELECT = `id, title, description, prerequisites, category_code, price_cents, funding_options, location_type, street, city, postcode, department_code, duration_hours, published_at, updated_at, center_id, training_centers(id, name, description, city, postcode, website, phone, email, logo_url, status, subscription_status), training_categories(code, family, label), training_sessions(${SESSION_COLUMNS})`;

const CENTER_SELECT =
  "id, name, description, street, address_complement, postcode, city, department_code, website, phone, email, logo_url, status, subscription_status, verified_at, updated_at";

const todayISO = () => new Date().toISOString().slice(0, 10);

export const seatsLeft = (s) => Math.max((s?.capacity || 0) - (s?.seats_taken || 0), 0);

/** Session réservable : programmée, pas commencée, inscriptions ouvertes, places restantes. */
export function isSessionOpen(s) {
  if (!s) return false;
  const today = todayISO();
  return (
    s.status === "scheduled" &&
    s.start_date > today &&
    (!s.registration_deadline || s.registration_deadline >= today) &&
    seatsLeft(s) > 0
  );
}

export const getOpenSessions = (sessions = []) =>
  sessions.filter(isSessionOpen).sort((a, b) => a.start_date.localeCompare(b.start_date));

/** Centre mis en avant dans le catalogue (Premium). */
export const isHighlightedCenter = (plan) => plan === "center_premium";

/** Badge « Centre vérifié » affiché pour les offres Plus et Premium. */
/** Badge « Centre vérifié » : tout centre validé par l'équipe (status = verified), quelle que soit son offre. */
export const hasVerifiedBadge = (center) => center?.status === "verified";

function withOpenSessions(rows) {
  return (rows ?? [])
    .map((t) => ({ ...t, openSessions: getOpenSessions(t.training_sessions) }))
    .filter((t) => t.openSessions.length > 0)
    .sort(
      (a, b) =>
        isHighlightedCenter(b.training_centers?.subscription_status) -
          isHighlightedCenter(a.training_centers?.subscription_status) ||
        a.openSessions[0].start_date.localeCompare(b.openSessions[0].start_date),
    );
}

/** Formations visibles, filtrables par catégorie, département ou centre. */
export async function fetchPublicTrainings({ category, department, centerId } = {}) {
  let query = supabase.from("trainings").select(CARD_SELECT).eq("status", "published").eq("is_publishable", true);
  if (category) query = query.eq("category_code", category);
  if (department) query = query.eq("department_code", department);
  if (centerId) query = query.eq("center_id", centerId);
  const { data, error } = await query;
  if (error) {
    console.error("[formations] catalogue :", error.message);
    return [];
  }
  return withOpenSessions(data);
}

/** Fiche d'une formation visible (null si introuvable, non publiée ou non publiable). */
export async function fetchPublicTraining(id) {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase
    .from("trainings")
    .select(DETAIL_SELECT)
    .eq("id", id)
    .eq("status", "published")
    .eq("is_publishable", true)
    .maybeSingle();
  if (error) {
    console.error("[formations] fiche :", error.message);
    return null;
  }
  if (!data) return null;
  return { ...data, openSessions: getOpenSessions(data.training_sessions) };
}

/** Centre vérifié (la RLS ne laisse voir que ceux-là aux visiteurs). */
/**
 * Centre vérifié depuis le paramètre d'URL : slug lisible (/centres/<nom>-<8 car.>)
 * ou ancien uuid. → { center, path } ; `path` = URL canonique (redirection si
 * elle diffère de l'URL demandée). Voir src/lib/public-paths.js.
 */
export async function fetchPublicCenter(param) {
  const parsed = parseEntityParam(param);
  if (!parsed) return null;
  let query = supabase.from("training_centers").select(CENTER_SELECT).eq("status", "verified");
  query = parsed.uuid
    ? query.eq("id", parsed.uuid)
    : query.gte("id", idRange(parsed.short)[0]).lte("id", idRange(parsed.short)[1]);
  const { data, error } = await query.limit(5);
  if (error) {
    console.error("[centres] fiche :", error.message);
    return null;
  }
  const center = (data ?? []).find((c) => centerPath(c) === `/centres/${param}`) ?? data?.[0];
  return center ? { center, path: centerPath(center) } : null;
}

/** Centres vérifiés (annuaire /centres, sitemap). */
export async function fetchPublicCenters() {
  const { data, error } = await supabase
    .from("training_centers")
    .select(`${CENTER_SELECT}, created_at`)
    .eq("status", "verified")
    .order("name");
  if (error) console.error("[centres] annuaire :", error.message);
  return data ?? [];
}

/** Catégories actives, triées comme dans l'app. */
export async function fetchPublicCategories() {
  const { data, error } = await supabase
    .from("training_categories")
    .select("code, family, label")
    .eq("is_active", true)
    .order("sort_order");
  if (error) {
    console.error("[formations] catégories :", error.message);
    return [];
  }
  return data ?? [];
}

/** Entrées du sitemap : formations visibles avec une session ouverte, et leurs centres. */
export async function fetchSitemapTrainings() {
  const { data, error } = await supabase
    .from("trainings")
    .select(`id, center_id, category_code, department_code, updated_at, training_sessions(${SESSION_COLUMNS})`)
    .eq("status", "published")
    .eq("is_publishable", true);
  if (error) return { trainings: [], centerIds: [] };
  const trainings = withOpenSessions(data);
  return { trainings, centerIds: [...new Set(trainings.map((t) => t.center_id))] };
}

const isUuid = (v) =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Adresse lisible : « 12 rue X, Bât. B, 75011 Paris ». */
export const formatAddress = (row) =>
  [row?.street, row?.address_complement, [row?.postcode, row?.city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

/** Texte court pour les descriptions SEO (voir src/lib/seo/text.js). */
export { excerpt } from "@/lib/seo/text";

/** Lien externe sûr : toujours en http(s), même si le centre a saisi « monsite.fr ». */
export const websiteHref = (url) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
