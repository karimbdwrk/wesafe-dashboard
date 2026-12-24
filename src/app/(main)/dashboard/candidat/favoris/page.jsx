"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { Bookmark, BookmarkX, Sparkles } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { toast } from "sonner";

import { formatRelativeDate, JobCard } from "@/components/job-card";
import { Button } from "@/components/ui/button";
import { currentCandidateId } from "@/lib/candidate/candidate";
import { toggleWish, useCandidateJobs } from "@/lib/candidate/job-actions";
import { fetchMyWishlist } from "@/lib/candidate/offers";

import { PageHeader, PageSkeleton, SectionTitle } from "../../_components/space-ui";

/*
 * Favoris du candidat (table wishlists), comme l'écran Favoris de l'app : les
 * offres enregistrées depuis /jobs ou l'app. Les offres retirées ou expirées
 * sont regroupées à part.
 *
 * Retirer est immédiat et réversible (« Annuler » dans la notification) plutôt
 * que confirmé : la carte s'efface, les autres glissent à sa place.
 */

// Ressort amorti critique : aucun rebond, interruptible
const SPRING = { type: "spring", bounce: 0, visualDuration: 0.35 };

/** « Il y a 3 jours » → « il y a 3 jours » dans une phrase. */
const savedLabel = (date) => {
  const rel = formatRelativeDate(date);
  if (!rel) return null;
  return /^\d/.test(rel) ? `le ${rel}` : rel.charAt(0).toLowerCase() + rel.slice(1);
};

export default function CandidateWishlistPage() {
  // Charge l'état partagé des favoris (utilisé par toggleWish)
  useCandidateJobs();
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const itemsRef = useRef(null);
  itemsRef.current = items;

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

  /** Remet des favoris retirés à leur place d'origine. */
  function restore(entries) {
    setItems((prev) => {
      const next = [...prev];
      for (const { item, index } of [...entries].sort((a, b) => a.index - b.index)) {
        if (!next.some((i) => i.jobId === item.jobId)) next.splice(Math.min(index, next.length), 0, item);
      }
      return next;
    });
  }

  /** Retire tout de suite, enregistre en arrière-plan, propose d'annuler. */
  async function remove(jobIds) {
    const current = itemsRef.current ?? [];
    const entries = current.map((item, index) => ({ item, index })).filter(({ item }) => jobIds.includes(item.jobId));
    if (!entries.length) return;
    setItems((prev) => prev.filter((i) => !jobIds.includes(i.jobId)));

    const results = await Promise.allSettled(jobIds.map((id) => toggleWish(id)));
    const failedIds = jobIds.filter((_, i) => results[i].status === "rejected");
    if (failedIds.length) {
      restore(entries.filter(({ item }) => failedIds.includes(item.jobId)));
      toast.error("Impossible de retirer cette offre. Réessayez.");
      return;
    }
    const removed = entries.filter(({ item }) => !failedIds.includes(item.jobId));
    toast.success(removed.length > 1 ? `${removed.length} offres retirées.` : "Offre retirée de vos favoris.", {
      action: {
        label: "Annuler",
        onClick: async () => {
          restore(removed);
          const back = await Promise.allSettled(removed.map(({ item }) => toggleWish(item.jobId)));
          if (back.some((r) => r.status === "rejected")) toast.error("Certaines offres n'ont pas pu être remises.");
        },
      },
    });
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

  return (
    <MotionConfig transition={SPRING} reducedMotion="user">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Mes favoris"
          description={
            available.length
              ? `${available.length} offre${available.length > 1 ? "s" : ""} enregistrée${available.length > 1 ? "s" : ""}, sur le site ou dans l'app.`
              : "Les offres que vous enregistrez, sur le site ou dans l'app."
          }
          actions={
            items.length > 0 && (
              <Button asChild variant="outline" className="rounded-full">
                <Link href="/jobs">Voir d'autres offres</Link>
              </Button>
            )
          }
        />

        {available.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Bookmark className="size-6" aria-hidden="true" />
            </span>
            <p className="mt-1 font-semibold text-[1.0625rem]">
              {gone.length ? "Aucune offre en ligne dans vos favoris" : "Aucun favori pour le moment"}
            </p>
            <p className="max-w-sm text-muted-foreground text-sm leading-relaxed">
              Touchez le signet d'une offre pour la garder sous la main et y revenir avant de postuler.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button asChild className="rounded-full">
                <Link href="/dashboard/candidat/offres">
                  <Sparkles className="mr-1.5 size-4" aria-hidden="true" />
                  Offres pour vous
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full">
                <Link href="/jobs">Toutes les offres</Link>
              </Button>
            </div>
          </div>
        )}

        {available.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <AnimatePresence initial={false} mode="popLayout">
              {available.map(({ jobId, job, savedAt }) => (
                <motion.div
                  key={jobId}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                >
                  <JobCard
                    job={job}
                    href={`/jobs/${jobId}`}
                    footer={
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
                          <Bookmark className="size-3.5 shrink-0 fill-primary text-primary" aria-hidden="true" />
                          <span className="truncate">
                            {savedAt ? `Enregistrée ${savedLabel(savedAt)}` : "Enregistrée"}
                          </span>
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            remove([jobId]);
                          }}
                          aria-label={`Retirer des favoris : ${job?.title ?? "offre"}`}
                        >
                          <BookmarkX className="mr-1 size-4" aria-hidden="true" />
                          Retirer
                        </Button>
                      </div>
                    }
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {gone.length > 0 && (
          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <button
                  type="button"
                  onClick={() => remove(gone.map((g) => g.jobId))}
                  className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  Tout retirer
                </button>
              }
            >
              Plus disponibles
            </SectionTitle>
            <ul className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs">
              <AnimatePresence initial={false}>
                {gone.map(({ jobId, job }) => (
                  <motion.li
                    key={jobId}
                    layout
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-3.5 border-border/60 border-b px-4 py-3 last:border-b-0"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
                      <Bookmark className="size-[1.125rem]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 opacity-70">
                      <span className="block truncate font-medium text-[0.9375rem] line-through decoration-muted-foreground/40">
                        {job?.title ?? "Offre supprimée"}
                      </span>
                      <span className="block truncate text-muted-foreground text-sm">
                        {[job?.companies?.name, "n'est plus en ligne"].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-9 shrink-0 rounded-full text-muted-foreground"
                      onClick={() => remove([jobId])}
                      aria-label={`Retirer des favoris : ${job?.title ?? "offre supprimée"}`}
                    >
                      <BookmarkX className="size-4" aria-hidden="true" />
                    </Button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        )}
      </div>
    </MotionConfig>
  );
}
