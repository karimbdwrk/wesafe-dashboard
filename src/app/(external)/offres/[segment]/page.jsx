import { notFound } from "next/navigation";

import { JobLanding } from "@/components/jobs/job-landing";
import { landingJobs, landingMetadata, liveLandings, resolveLanding } from "@/lib/job-landings";
import { getPublishedJobs } from "@/lib/jobs-server";

/**
 * /offres/<métier> (« agent-de-securite ») ou /offres/<région> (« ile-de-france »).
 * Segment inconnu → 404 ; aucune offre → page affichée en noindex.
 */
export const revalidate = 3600;

export async function generateStaticParams() {
  const jobs = await getPublishedJobs();
  return liveLandings(jobs)
    .filter((p) => !(p.metier && p.region))
    .map((p) => ({ segment: (p.metier ?? p.region).slug }));
}

export async function generateMetadata({ params }) {
  const { segment } = await params;
  const landing = resolveLanding(segment);
  if (!landing) return {};
  return landingMetadata(landing, landingJobs(await getPublishedJobs(), landing));
}

export default async function OffresSegmentPage({ params }) {
  const { segment } = await params;
  const landing = resolveLanding(segment);
  if (!landing) notFound();
  const allJobs = await getPublishedJobs();
  return <JobLanding landing={landing} jobs={landingJobs(allJobs, landing)} allJobs={allJobs} />;
}
