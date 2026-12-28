/**
 * Durée de validité d'une offre côté site (listes publiques, sitemap, JSON-LD
 * JobPosting, page /jobs/[id]). Règle unique, côté site seulement (l'app garde
 * ses propres listes) :
 *  - fin = date de fin, sinon dernière vacation, sinon dernière mise en ligne
 *    (`last_published_at`, migration 20270209090000 de l'app ; à défaut création) + 30 jours ;
 *  - une Last Minute sort des listes avec `is_listed` (règle en base,
 *    migration 20270115090000 de l'app).
 * Une offre expirée reste lisible par lien direct (bandeau, noindex), mais
 * n'est plus listée, ni dans le sitemap, ni décrite en JobPosting.
 */

export const JOB_VALIDITY_DAYS = 30;

const DAY = /^\d{4}-\d{2}-\d{2}/;

/** Date du jour à Paris, « AAAA-MM-JJ ». */
export function parisDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(date);
}

function parseVacations(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Dernier jour de validité de l'offre, « AAAA-MM-JJ » (null sans aucune date). */
export function jobValidThrough(job) {
  if (DAY.test(job?.end_date ?? "")) return job.end_date.slice(0, 10);

  const lastVacation = parseVacations(job?.vacations)
    .map((v) => v?.date)
    .filter((d) => DAY.test(d ?? ""))
    .sort()
    .at(-1);
  if (lastVacation) return lastVacation.slice(0, 10);

  const publishedAt = job?.last_published_at ?? job?.created_at;
  const published = publishedAt ? new Date(publishedAt) : null;
  if (!published || Number.isNaN(published.getTime())) return null;
  return parisDate(new Date(published.getTime() + JOB_VALIDITY_DAYS * 86_400_000));
}

/** Offre expirée : Last Minute périmée (is_listed = false) ou dernier jour de validité passé. */
export function isJobExpired(job, today = parisDate()) {
  if (job?.is_listed === false) return true;
  const end = jobValidThrough(job);
  return Boolean(end && end < today);
}
