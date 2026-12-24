"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { Bookmark, BookmarkX } from "lucide-react";
import { toast } from "sonner";

import { JobCard } from "@/components/job-card";
import { Button } from "@/components/ui/button";
import { currentCandidateId } from "@/lib/candidate/candidate";
import { toggleWish, useCandidateJobs } from "@/lib/candidate/job-actions";
import { fetchMyWishlist } from "@/lib/candidate/offers";

import { EmptyState, ListGroup, ListRow, PageHeader, PageSkeleton, SectionTitle } from "../../_components/space-ui";

/*
 * Favoris du candidat (table wishlists), comme l'écran Favoris de l'app : les
 * offres enregistrées depuis /jobs ou l'app. Les offres retirées ou expirées
 * sont regroupées à part.
 */

export default function CandidateWishlistPage() {
  // Charge l'état partagé des favoris (utilisé par toggleWish)
  useCandidateJobs();
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        setItems(await fetchMyWishlist(await currentCandidateId()));
      } catch (e) {
        console.error("[candidat] favoris :", e);
        setFailed(true);
      }
    })();
  }, []);

  async function remove(jobId) {
    setBusy(jobId);
    try {
      await toggleWish(jobId);
      setItems((prev) => prev.filter((i) => i.jobId !== jobId));
      toast.success("Offre retirée de vos favoris.");
    } catch {
      toast.error("Impossible de retirer cette offre. Réessayez.");
    } finally {
      setBusy(null);
    }
  }

  if (failed) {
    return (
      <PageHeader
        title="Mes favoris"
        description="Impossible de charger vos favoris. Vérifiez votre connexion puis rechargez la page."
      />
    );
  }
  if (!items) return <PageSkeleton />;

  const available = items.filter((i) => !i.unavailable);
  const gone = items.filter((i) => i.unavailable);

  const removeButton = (jobId) => (
    <Button
      size="sm"
      variant="ghost"
      className="w-full text-muted-foreground"
      disabled={busy === jobId}
      onClick={() => remove(jobId)}
    >
      <BookmarkX className="mr-1.5 size-4" aria-hidden="true" />
      Retirer des favoris
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Mes favoris" description="Les offres que vous avez enregistrées, sur le site ou dans l'app." />

      {items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Aucun favori"
          description="Enregistrez une offre avec le signet de sa page pour la retrouver ici."
          action={
            <Button asChild className="rounded-full">
              <Link href="/jobs">Voir les offres</Link>
            </Button>
          }
        />
      ) : (
        <>
          {available.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {available.map(({ jobId, job }) => (
                <JobCard key={jobId} job={job} href={`/jobs/${jobId}`} footer={removeButton(jobId)} />
              ))}
            </div>
          )}
          {gone.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle>Offres plus disponibles</SectionTitle>
              <ListGroup>
                {gone.map(({ jobId, job }) => (
                  <ListRow
                    key={jobId}
                    icon={Bookmark}
                    iconTone="bg-muted text-muted-foreground"
                    title={job?.title ?? "Offre supprimée"}
                    subtitle={job?.companies?.name ?? "Cette offre n'est plus en ligne"}
                    trailing={
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy === jobId}
                        onClick={() => remove(jobId)}
                        aria-label="Retirer des favoris"
                      >
                        <BookmarkX className="size-4" aria-hidden="true" />
                      </Button>
                    }
                  />
                ))}
              </ListGroup>
            </section>
          )}
        </>
      )}
    </div>
  );
}
