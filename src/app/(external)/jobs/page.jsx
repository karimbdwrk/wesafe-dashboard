import { parseJobFilters } from "@/lib/job-filters";
import { getPublishedJobs } from "@/lib/jobs-server";

import { JobsBrowser } from "./_components/jobs-browser";

/**
 * Offres d'emploi, rendues côté serveur avec les filtres de l'URL
 * (?categorie=aps&region=ile-de-france&contrat=cdi&type=last-minute&q=…).
 */
export default async function JobsPage({ searchParams }) {
  const [jobs, filters] = await Promise.all([getPublishedJobs(), searchParams.then(parseJobFilters)]);
  return <JobsBrowser jobs={jobs} initialFilters={filters} />;
}
