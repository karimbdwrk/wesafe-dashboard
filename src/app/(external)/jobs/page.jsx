import { LandingLinks } from "@/components/jobs/landing-links";
import { CATEGORY } from "@/constants/categories";
import { parseJobFilters } from "@/lib/job-filters";
import { landingForJobFilters } from "@/lib/job-landings";
import { getPublishedJobs } from "@/lib/jobs-server";
import { pageMetadata } from "@/lib/seo";

import { JobsBrowser } from "./_components/jobs-browser";

const TITLE = "Offres d'emploi en sécurité privée";
const DESCRIPTION =
  "Consultez les offres d'emploi en sécurité privée : CDI, CDD, missions last minute. Postulez en quelques clics avec WeSafe.";

/**
 * Titre d'une liste filtrée : « Offres d'emploi APS (CDI) en Île-de-France ».
 * La recherche libre (?q=) n'entre pas dans le titre.
 */
function filteredTitle({ category, region, contract, lastMinute }) {
  const acronym = CATEGORY.find((c) => c.id === category)?.acronym;
  return [
    lastMinute ? "Missions Last Minute" : "Offres d'emploi",
    acronym,
    contract ? `(${contract.toUpperCase()})` : null,
    region ? `en ${region}` : "en sécurité privée",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Listes filtrées : titre propre. Filtrée par métier et/ou région seulement →
 * canonical vers la page /offres/… équivalente ; autres filtres → noindex
 * (canonical vers /jobs), comme /formations.
 */
export async function generateMetadata({ searchParams }) {
  const filters = parseJobFilters(await searchParams);
  const filtered = Boolean(
    filters.category || filters.region || filters.contract || filters.lastMinute || filters.query,
  );
  const landing = landingForJobFilters(filters);
  return pageMetadata({
    title: filtered ? filteredTitle(filters) : TITLE,
    description: DESCRIPTION,
    path: landing ?? "/jobs",
    noindex: filtered && !landing,
  });
}

/**
 * Offres d'emploi, rendues côté serveur avec les filtres de l'URL
 * (?categorie=aps&region=ile-de-france&contrat=cdi&type=last-minute&q=…).
 */
export default async function JobsPage({ searchParams }) {
  const [jobs, filters] = await Promise.all([getPublishedJobs(), searchParams.then(parseJobFilters)]);
  return (
    <>
      <JobsBrowser jobs={jobs} initialFilters={filters} />
      <LandingLinks jobs={jobs} />
    </>
  );
}
