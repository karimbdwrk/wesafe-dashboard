import Link from "next/link";

import { ChevronRight, GraduationCap, Sprout } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { PublicTrainingCard } from "@/components/trainings/public-training-card";
import { TrainingLandingLinks } from "@/components/trainings/training-landing-links";
import { departements } from "@/constants/departements";
import { pageMetadata } from "@/lib/seo";
import { BEGINNER_TRAINING_CATEGORIES, TRAINING_FAMILIES } from "@/lib/training/catalog";
import { fetchPublicCategories, fetchPublicTrainings } from "@/lib/training/public";
import { landingForTrainingFilters } from "@/lib/training-landings";

import { CatalogFilters } from "./_components/catalog-filters";

const TITLE = "Formations sécurité privée : SSIAP, APS, SST…";
const DESCRIPTION =
  "Trouvez une formation en sécurité privée près de chez vous : TFP APS, MAC, SSIAP, SST, cynophile… Centres vérifiés, réservation gratuite sur le site ou dans l'app WeSafe.";

/**
 * Filtrée par catégorie et/ou département → canonical vers la page
 * /formation/… équivalente (noindex comme elle s'il n'y a aucune session) ;
 * filtre inconnu → noindex, canonical /formations.
 */
export async function generateMetadata({ searchParams }) {
  const { categorie, departement } = await searchParams;
  const filtered = Boolean(categorie || departement);
  const categories = filtered ? await fetchPublicCategories() : [];
  const landing = filtered
    ? landingForTrainingFilters({ category: categorie, department: departement }, categories)
    : null;
  const empty = landing
    ? (await fetchPublicTrainings({ category: categorie, department: departement })).length === 0
    : false;
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: landing ?? "/formations",
    noindex: filtered && (!landing || empty),
  });
}

export default async function FormationsPage({ searchParams }) {
  const { categorie = "", departement = "" } = await searchParams;
  const categories = await fetchPublicCategories();
  const category = categories.some((c) => c.code === categorie) ? categorie : "";
  const department = departements.some((d) => d.code === departement) ? departement : "";
  const trainings = await fetchPublicTrainings({ category, department });

  const labelOf = Object.fromEntries(categories.map((c) => [c.code, c.label]));
  const filtered = Boolean(category || department);
  const groups = TRAINING_FAMILIES.map((f) => ({
    code: f.code,
    label: f.label,
    items: categories.filter((c) => c.family === f.code),
  })).filter((g) => g.items.length > 0);
  const beginner = BEGINNER_TRAINING_CATEGORIES.filter((c) => labelOf[c.code]);

  return (
    <div className="mt-16 min-h-screen bg-background">
      {/* En-tête */}
      <section className="px-6 pt-14 pb-10 text-center md:pt-20">
        <div className="mx-auto max-w-3xl">
          <p className="text-eyebrow text-primary">Formations</p>
          <h1 className="mt-4 text-display text-foreground">Formez-vous aux métiers de la sécurité.</h1>
          <p className="mx-auto mt-5 max-w-xl text-body-lg text-muted-foreground">
            Des sessions proposées par des centres vérifiés par WeSafe. Réservation gratuite sur le site ou dans
            l&apos;app, règlement auprès du centre (CPF, France Travail, OPCO…).
          </p>
        </div>
      </section>

      <div className="group/catalog mx-auto max-w-6xl px-6 pb-20">
        {/* Débuter dans la sécurité : formations d'entrée dans le métier */}
        {!filtered && beginner.length > 0 && (
          <section aria-labelledby="beginner-heading" className="mb-14">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <Sprout className="size-[18px]" aria-hidden="true" />
              </span>
              <h2 id="beginner-heading" className="text-headline text-foreground">
                Vous débutez dans la sécurité ?
              </h2>
            </div>
            <p className="mt-2 max-w-3xl text-[0.9375rem] text-muted-foreground leading-relaxed">
              Pas encore de carte professionnelle ni de diplôme : commencez par l&apos;une de ces formations. Dans
              l&apos;app, activez « Je débute dans la sécurité » pour être guidé jusqu&apos;à votre premier poste.
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
              {beginner.map((c) => (
                <li key={c.code}>
                  <Link
                    href={`/formations?categorie=${c.code}`}
                    scroll={false}
                    className="group flex h-full items-center gap-4 rounded-[20px] border border-border/70 bg-card p-5 outline-none transition-[border-color,transform] duration-200 hover:border-emerald-500/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.99]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">
                        {c.label}
                      </span>
                      <span className="mt-1 block text-[0.8125rem] text-muted-foreground leading-snug">
                        {c.description}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Filtres + résultats */}
        <section aria-labelledby="catalog-heading">
          <div className="flex flex-col gap-4 border-border/60 border-b pb-5 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 id="catalog-heading" className="text-title text-foreground">
                {filtered ? "Résultats" : "Toutes les formations"}
              </h2>
              <p className="mt-1 text-[0.9375rem] text-muted-foreground" aria-live="polite">
                {trainings.length === 0
                  ? "Aucune session ouverte"
                  : `${trainings.length} formation${trainings.length > 1 ? "s" : ""} avec des places disponibles`}
              </p>
            </div>
            <CatalogFilters groups={groups} departments={departements} category={category} department={department} />
          </div>

          <div className="mt-8 transition-opacity duration-200 group-has-[[data-pending]]/catalog:opacity-50">
            {trainings.length > 0 ? (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {trainings.map((t) => (
                  <li key={t.id} className="flex">
                    <PublicTrainingCard training={t} categoryLabel={labelOf[t.category_code]} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center px-6 py-20 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                  <GraduationCap className="size-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <p className="mt-4 font-semibold text-foreground">
                  {filtered ? "Aucune session ne correspond" : "Aucune session ouverte pour le moment"}
                </p>
                <p className="mt-1 max-w-md text-[0.875rem] text-muted-foreground">
                  {filtered
                    ? "Élargissez la recherche à toute la France ou à toutes les formations."
                    : "Les centres publient régulièrement de nouvelles sessions. Revenez bientôt."}
                </p>
                {filtered && (
                  <Link
                    href="/formations"
                    scroll={false}
                    className="mt-5 inline-flex h-9 items-center rounded-full bg-muted px-4 font-semibold text-[0.8125rem] text-foreground active:opacity-70"
                  >
                    Voir toutes les formations
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {!filtered && <TrainingLandingLinks trainings={trainings} categories={categories} />}

      {/* Réserver / centres */}
      <section className="border-border/60 border-t bg-secondary/30 px-6 py-20">
        <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-2">
          <div className="flex flex-col rounded-[28px] border border-border/70 bg-card p-8">
            <h2 className="text-headline text-foreground">Réservez en ligne ou dans l&apos;app</h2>
            <p className="mt-2 flex-1 text-[0.9375rem] text-muted-foreground leading-relaxed">
              La réservation est gratuite pour les candidats, depuis la fiche de la formation ou dans l&apos;app. Le
              centre confirme votre place, puis vous réglez directement auprès de lui.
            </p>
            <AppStoreBadges height={40} className="mt-6" />
          </div>
          <div className="flex flex-col rounded-[28px] border border-border/70 bg-card p-8">
            <h2 className="text-headline text-foreground">Vous êtes un centre de formation ?</h2>
            <p className="mt-2 flex-1 text-[0.9375rem] text-muted-foreground leading-relaxed">
              Publiez vos sessions, gérez vos réservations et recrutez vos formateurs. Gratuit jusqu&apos;à 3 sessions
              actives.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href="/auth/register?role=center"
                className="inline-flex h-10 items-center rounded-full bg-foreground px-5 font-semibold text-[0.875rem] text-background transition-opacity hover:opacity-90 active:opacity-70"
              >
                Inscrire mon centre
              </Link>
              <Link
                href="/tarifs#centres"
                className="inline-flex h-10 items-center rounded-full bg-muted px-5 font-semibold text-[0.875rem] text-foreground transition-colors hover:bg-muted/70 active:opacity-70"
              >
                Voir les tarifs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
