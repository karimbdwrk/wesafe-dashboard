import { cache } from "react";

import { fetchPublicCategories, fetchPublicTrainings } from "@/lib/training/public";

/** Catalogue public et catégories, lus une fois par rendu (métadonnées + page). */
export const getTrainingCatalog = cache(async () => {
  const [trainings, categories] = await Promise.all([fetchPublicTrainings(), fetchPublicCategories()]);
  return { trainings, categories };
});
