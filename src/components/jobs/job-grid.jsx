"use client";

import { JobCard } from "@/components/job-card";

/** Grille d'offres des pages publiques (fiche entreprise, pages /offres/…) ; JobCard a des boutons : composant client. */
export function JobGrid({ jobs }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} href={`/jobs/${job.id}`} />
      ))}
    </div>
  );
}
