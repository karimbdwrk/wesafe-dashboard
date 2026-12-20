import Link from "next/link";
import { notFound } from "next/navigation";

import { ChevronLeft } from "lucide-react";

import { JobDetail } from "@/components/jobs/job-detail";
import { isJobExpired } from "@/lib/job-validity";
import { getPublicJob } from "@/lib/jobs-server";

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
      <div className="mx-auto max-w-3xl px-6 pt-6 md:pt-10 lg:px-10">
        <Link
          href="/jobs"
          className="-ml-1.5 inline-flex h-9 items-center gap-0.5 rounded-full pr-3 pl-1.5 font-medium text-[0.9375rem] text-primary transition-colors hover:bg-primary/10 active:opacity-60"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
          Offres
        </Link>

        <div className="mt-6">
          <JobDetail job={job} expired={isJobExpired(job)} />
        </div>
      </div>
    </div>
  );
}
