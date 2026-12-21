import { notFound } from "next/navigation";

import { TrainingLanding } from "@/components/trainings/training-landing";
import { getPublishedJobs } from "@/lib/jobs-server";
import {
  liveTrainingLandings,
  resolveTrainingLanding,
  trainingLandingMetadata,
  trainingLandingTrainings,
} from "@/lib/training-landings";
import { getTrainingCatalog } from "@/lib/training-landings-server";

/**
 * /formation/<type>/<département> (« ssiap-1/paris-75 »).
 * Type ou département inconnus → 404 ; aucune session ouverte → page affichée en noindex.
 */
export const revalidate = 3600;

export async function generateStaticParams() {
  const { trainings, categories } = await getTrainingCatalog();
  return liveTrainingLandings(trainings, categories)
    .filter((p) => p.type && p.department)
    .map((p) => ({ segment: p.type.slug, departement: p.department.slug }));
}

export async function generateMetadata({ params }) {
  const { segment, departement } = await params;
  const { trainings, categories } = await getTrainingCatalog();
  const landing = resolveTrainingLanding(segment, departement, categories);
  if (!landing) return {};
  return trainingLandingMetadata(landing, trainingLandingTrainings(trainings, landing));
}

export default async function FormationTypeDepartementPage({ params }) {
  const { segment, departement } = await params;
  const [{ trainings, categories }, jobs] = await Promise.all([getTrainingCatalog(), getPublishedJobs()]);
  const landing = resolveTrainingLanding(segment, departement, categories);
  if (!landing) notFound();
  return (
    <TrainingLanding
      landing={landing}
      trainings={trainingLandingTrainings(trainings, landing)}
      allTrainings={trainings}
      categories={categories}
      jobs={jobs}
    />
  );
}
