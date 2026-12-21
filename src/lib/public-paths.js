/**
 * URL lisibles des fiches publiques, sans colonne en base :
 *   /entreprises/guardium-security-b44240b3
 *   /centres/formasecu-paris-1a2b3c4d
 * = nom en slug + 8 premiers caractères de l'id. La fiche est retrouvée par
 * ces 8 caractères (`idRange`) ; un nom modifié ou une ancienne URL /<uuid>
 * redirige en permanence vers l'URL courante.
 * Les offres gardent /jobs/<uuid> : l'app ouvre ces liens et lit l'uuid.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_SUFFIX = /-([0-9a-f]{8})$/i;

export function slugify(text) {
  return (
    String(text ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " et ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60)
      .replace(/-$/, "") || "fiche"
  );
}

/** « guardium-security-b44240b3 » */
export const entitySlug = ({ id, name }) => `${slugify(name)}-${String(id).slice(0, 8).toLowerCase()}`;

export const companyPath = (company) => `/entreprises/${entitySlug(company)}`;
export const centerPath = (center) => `/centres/${entitySlug(center)}`;

/** Fiche entreprise publique : entreprises validées seulement. */
export const isPublicCompany = (company) => company?.company_status === "active";

/**
 * Paramètre d'URL → { uuid } (ancienne URL) ou { short } (URL lisible), null sinon.
 */
export function parseEntityParam(param) {
  const value = decodeURIComponent(String(param ?? "")).toLowerCase();
  if (UUID.test(value)) return { uuid: value };
  const match = SHORT_SUFFIX.exec(value);
  return match ? { short: match[1] } : null;
}

/** Bornes d'uuid commençant par `short` (filtre gte/lte, sans colonne en plus). */
export const idRange = (short) => [`${short}-0000-0000-0000-000000000000`, `${short}-ffff-ffff-ffff-ffffffffffff`];
