import Link from "next/link";

import { ChevronRight, GraduationCap, Search, Sprout } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { PublicTrainingCard } from "@/components/trainings/public-training-card";
import { Button } from "@/components/ui/button";
import { departements } from "@/constants/departements";
import { BEGINNER_TRAINING_CATEGORIES, TRAINING_FAMILIES } from "@/lib/training/catalog";
import { fetchPublicCategories, fetchPublicTrainings } from "@/lib/training/public";

const TITLE = "Formations sécurité privée : SSIAP, APS, SST…";
const DESCRIPTION =
  "Trouvez une formation en sécurité privée près de chez vous : TFP APS, MAC, SSIAP, SST, cynophile… Sessions proposées par des centres de formation vérifiés, réservation gratuite dans l'app WeSafe.";

export async function generateMetadata({ searchParams }) {
  const { categorie, departement } = await searchParams;
  const filtered = Boolean(categorie || departement);
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/formations" },
    // Les combinaisons de filtres ne sont pas des pages à indexer.
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      url: "/formations",
      siteName: "WeSafe",
      locale: "fr_FR",
      type: "website",
    },
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  };
}

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default async function FormationsPage({ searchParams }) {
  const { categorie = "", departement = "" } = await searchParams;
  const categories = await fetchPublicCategories();
  const category = categories.some((c) => c.code === categorie) ? categorie : "";
  const department = departements.some((d) => d.code === departement) ? departement : "";
  const trainings = await fetchPublicTrainings({ category, department });

  const labelOf = Object.fromEntries(categories.map((c) => [c.code, c.label]));
  const filtered = Boolean(category || department);

  return (
    <div className="mt-16 min-h-screen bg-background">
      <section className="border-border border-b bg-primary py-16">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <p className="mb-3 font-medium text-primary-foreground/60 text-sm uppercase tracking-widest">Formations</p>
          <h1 className="font-(family-name:--font-heading) mb-5 font-bold text-4xl text-primary-foreground md:text-5xl">
            Formez-vous aux métiers de la sécurité
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-primary-foreground/75 leading-relaxed">
            Sessions proposées par des centres de formation vérifiés par WeSafe. Réservez gratuitement dans l&apos;app,
            le règlement se fait directement auprès du centre (CPF, France Travail, OPCO…).
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-6 py-12">
        <form
          method="get"
          action="/formations"
          className="mb-10 grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 md:grid-cols-[1fr_1fr_auto]"
        >
          <label className="flex flex-col gap-1.5 text-muted-foreground text-xs">
            Formation
            <select name="categorie" defaultValue={category} className={selectClass}>
              <option value="">Toutes les formations</option>
              {TRAINING_FAMILIES.map((family) => {
                const items = categories.filter((c) => c.family === family.code);
                if (!items.length) return null;
                return (
                  <optgroup key={family.code} label={family.label}>
                    {items.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-muted-foreground text-xs">
            Département
            <select name="departement" defaultValue={department} className={selectClass}>
              <option value="">Toute la France</option>
              {departements.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.nom}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" className="h-10 gap-2">
              <Search className="h-4 w-4" aria-hidden="true" />
              Rechercher
            </Button>
            {filtered && (
              <Button asChild variant="ghost" className="h-10">
                <Link href="/formations">Effacer</Link>
              </Button>
            )}
          </div>
        </form>

        {/* Débuter dans la sécurité : formations d'entrée dans le métier */}
        {!filtered && (
          <section className="mb-12 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="mb-5 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                <Sprout className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-(family-name:--font-heading) font-bold text-foreground text-xl">
                  Vous débutez dans la sécurité ?
                </h2>
                <p className="text-muted-foreground text-sm leading-6">
                  Pas encore de carte professionnelle ni de diplôme : commencez par l&apos;une de ces formations. Dans
                  l&apos;app, activez « Je débute dans la sécurité » : votre profil est vérifié sans document
                  professionnel et vous êtes guidé jusqu&apos;à votre premier poste.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {BEGINNER_TRAINING_CATEGORIES.filter((c) => labelOf[c.code]).map((c) => (
                <Link
                  key={c.code}
                  href={`/formations?categorie=${c.code}`}
                  className="group flex items-start gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-emerald-400"
                >
                  <span className="flex-1">
                    <span className="block font-semibold text-foreground text-sm">{c.label}</span>
                    <span className="mt-1 block text-muted-foreground text-xs leading-5">{c.description}</span>
                  </span>
                  <ChevronRight
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          </section>
        )}

        <p className="mb-5 text-muted-foreground text-sm" aria-live="polite">
          {trainings.length === 0
            ? "Aucune session ouverte"
            : `${trainings.length} formation${trainings.length > 1 ? "s" : ""} avec des sessions ouvertes`}
        </p>

        {trainings.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {trainings.map((t) => (
              <PublicTrainingCard key={t.id} training={t} categoryLabel={labelOf[t.category_code]} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border border-dashed bg-card px-6 py-16 text-center">
            <GraduationCap className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="font-semibold text-foreground">
              {filtered ? "Aucune session ne correspond à votre recherche" : "Aucune session ouverte pour le moment"}
            </p>
            <p className="max-w-md text-muted-foreground text-sm">
              {filtered
                ? "Élargissez la recherche à toute la France ou à toutes les formations."
                : "Les centres de formation publient régulièrement de nouvelles sessions. Revenez bientôt."}
            </p>
            {filtered && (
              <Button asChild variant="outline" className="mt-2">
                <Link href="/formations">Voir toutes les formations</Link>
              </Button>
            )}
          </div>
        )}

        <section className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-8">
            <h2 className="font-(family-name:--font-heading) font-bold text-foreground text-xl">
              Réservez dans l&apos;app WeSafe
            </h2>
            <p className="text-muted-foreground text-sm leading-6">
              La réservation est gratuite et réservée aux candidats. Le centre confirme votre place, puis vous réglez
              directement auprès de lui.
            </p>
            <AppStoreBadges className="mt-2" />
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-8">
            <h2 className="font-(family-name:--font-heading) font-bold text-foreground text-xl">
              Vous êtes un centre de formation ?
            </h2>
            <p className="text-muted-foreground text-sm leading-6">
              Publiez vos sessions, gérez vos réservations et recrutez vos formateurs. Gratuit jusqu&apos;à 3 sessions
              actives. Créez votre centre depuis l&apos;app, puis gérez-le aussi depuis votre espace web.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <Link href="/tarifs#centres">Voir les tarifs centres</Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/auth/login">Accéder à mon espace centre</Link>
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
