import { CATEGORY } from "@/constants/categories";
import { regions } from "@/constants/regions";

/**
 * Filtres de la liste /jobs dans l'URL, lus par la page serveur (HTML déjà
 * filtré) et réécrits par la page quand le visiteur change un filtre.
 */
// ?contrat=cdi|cdd · ?categorie=aps · ?region=ile-de-france · ?type=last-minute · ?q=texte

export const slugify = (s) =>
  (s ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const regionFromSlug = (slug) => regions.find((r) => slugify(r.nom) === slug)?.nom ?? "";

const first = (v) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Filtres valides lus dans les searchParams (les valeurs inconnues sont ignorées). */
export function parseJobFilters(searchParams = {}) {
  const contract = first(searchParams.contrat);
  const category = first(searchParams.categorie);
  return {
    contract: contract === "cdi" || contract === "cdd" ? contract : "",
    category: CATEGORY.some((c) => c.id === category) ? category : "",
    region: regionFromSlug(first(searchParams.region)),
    lastMinute: first(searchParams.type) === "last-minute",
    query: first(searchParams.q).slice(0, 80),
  };
}

/** Filtres → chaîne de requête (sans « ? »), dans un ordre stable. */
export function jobFiltersToQuery({ contract, category, region, lastMinute, query }) {
  const params = new URLSearchParams();
  if (category) params.set("categorie", category);
  if (region) params.set("region", slugify(region));
  if (contract) params.set("contrat", contract);
  if (lastMinute) params.set("type", "last-minute");
  if (query?.trim()) params.set("q", query.trim());
  return params.toString();
}
