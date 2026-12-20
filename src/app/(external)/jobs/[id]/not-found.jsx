import Link from "next/link";

import { ChevronLeft, Search } from "lucide-react";

/** Offre inexistante, retirée ou pourvue : réponse 404 avec un retour vers les offres. */
export default function JobNotFound() {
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
          <div className="flex flex-col items-center py-24 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Search className="size-5 text-muted-foreground" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-semibold text-[1.25rem] text-foreground">Offre introuvable</h1>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
              Elle a peut-être été pourvue ou retirée par l'entreprise.
            </p>
            <Link
              href="/jobs"
              className="mt-6 inline-flex h-10 items-center rounded-full bg-muted px-5 font-semibold text-[0.875rem] text-foreground active:opacity-70"
            >
              Voir toutes les offres
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
