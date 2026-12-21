import { notFound } from "next/navigation";

import { JobDetail } from "@/components/jobs/job-detail";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { landingPath, metierOfJob } from "@/lib/job-landings";
import { isJobExpired } from "@/lib/job-validity";
import { getPublicJob } from "@/lib/jobs-server";

/** Étape du fil d'Ariane vers la page du métier (/offres/<métier>), si le métier est connu. */
function landingCrumb(job) {
  const metier = metierOfJob(job);
  return metier ? [{ name: metier.short, path: landingPath({ metier }) }] : [];
}

/**
 * Page d'une offre, rendue côté serveur (contenu complet dans le HTML).
 * Une offre expirée reste lisible (liens de l'app, candidats) avec un bandeau,
 * en noindex et sans JobPosting (layout).
 */
export default async function JobPage({ params }) {
  const { id } = await params;
  const job = await getPublicJob(id);
  if (!job) notFound();

  return (
    <div className="mt-16 min-h-dvh bg-background">
      {/* Marge basse : en fin de page, la barre « Postuler » ne se colle pas au pied de page */}
      <div className="mx-auto max-w-3xl px-6 pt-6 pb-16 md:pt-10 md:pb-24 lg:px-10">
        <Breadcrumbs
          items={[
            { name: "Accueil", path: "/" },
            { name: "Offres", path: "/jobs" },
            ...landingCrumb(job),
            { name: job.title.trim(), path: `/jobs/${job.id}` },
          ]}
        />

        <div className="mt-6">
          <JobDetail job={job} expired={isJobExpired(job)} />
        </div>
      </div>
    </div>
  );
}
