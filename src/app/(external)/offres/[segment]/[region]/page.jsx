import { notFound } from "next/navigation";

import { JobLanding } from "@/components/jobs/job-landing";
import { landingJobs, landingMetadata, liveLandings, resolveLanding } from "@/lib/job-landings";
import { getPublishedJobs } from "@/lib/jobs-server";

/**
 * /offres/<métier>/<région> (« agent-ssiap-1/ile-de-france »).
 * Métier ou région inconnus → 404 ; aucune offre → page affichée en noindex.
 */
export const revalidate = 3600;

export async function generateStaticParams() {
  const jobs = await getPublishedJobs();
  return liveLandings(jobs)
    .filter((p) => p.metier && p.region)
    .map((p) => ({ segment: p.metier.slug, region: p.region.slug }));
}

export async function generateMetadata({ params }) {
  const { segment, region } = await params;
  const landing = resolveLanding(segment, region);
  if (!landing) return {};
  return landingMetadata(landing, landingJobs(await getPublishedJobs(), landing));
}

export default async function OffresMetierRegionPage({ params }) {
  const { segment, region } = await params;
  const landing = resolveLanding(segment, region);
  if (!landing) notFound();
  const allJobs = await getPublishedJobs();
  return <JobLanding landing={landing} jobs={landingJobs(allJobs, landing)} allJobs={allJobs} />;
}
