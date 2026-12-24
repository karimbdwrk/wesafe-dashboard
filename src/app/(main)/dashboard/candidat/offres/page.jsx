"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { FileText, MapPin, Search, Sparkles } from "lucide-react";

import { JobCard } from "@/components/job-card";
import { Button } from "@/components/ui/button";
import { CATEGORY } from "@/constants/categories";
import { regions } from "@/constants/regions";
import { currentCandidateId } from "@/lib/candidate/candidate";
import { fetchSuggestedOffers } from "@/lib/candidate/offers";

import { EmptyState, PageHeader, PageSkeleton, Pill } from "../../_components/space-ui";

/*
 * « Offres pour vous » : offres des métiers accessibles avec les cartes et
 * diplômes vérifiés du candidat, dans sa région (miroir de wesafe-app/app/suggestions.jsx).
 */

const regionName = (code) => regions.find((r) => r.code === String(code))?.nom ?? null;
const categoryLabel = (id) => CATEGORY.find((c) => c.id === id)?.acronym ?? id.toUpperCase();

export default function CandidateOffersPage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setData(await fetchSuggestedOffers(await currentCandidateId()));
      } catch (e) {
        console.error("[candidat] offres pour vous :", e);
        setFailed(true);
      }
    })();
  }, []);

  if (failed) {
    return (
      <PageHeader
        title="Offres pour vous"
        description="Impossible de charger les offres. Vérifiez votre connexion puis rechargez la page."
      />
    );
  }
  if (!data) return <PageSkeleton />;

  const { categories, regionCode, jobs } = data;
  const region = regionName(regionCode);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Offres pour vous"
        description="Les offres des métiers que vos cartes et diplômes vérifiés vous permettent d'exercer, dans votre région."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/jobs">
              <Search className="mr-1.5 size-4" aria-hidden="true" />
              Toutes les offres
            </Link>
          </Button>
        }
      />

      {(region || categories.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {region && (
            <Pill className="bg-muted text-foreground">
              <MapPin className="size-3" aria-hidden="true" />
              {region}
            </Pill>
          )}
          {categories.map((c) => (
            <Pill key={c} className="bg-primary/10 text-primary">
              {categoryLabel(c)}
            </Pill>
          ))}
        </div>
      )}

      {categories.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aucun métier accessible pour l'instant"
          description="Les suggestions s'appuient sur vos cartes professionnelles et diplômes vérifiés. Envoyez-les : dès leur validation, les offres correspondantes apparaîtront ici."
          action={
            <Button asChild className="rounded-full">
              <Link href="/dashboard/candidat/documents">Mes documents</Link>
            </Button>
          }
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Aucune offre pour le moment"
          description={
            region
              ? `Aucune offre en ligne pour vos métiers en ${region}. Revenez bientôt ou parcourez toutes les offres.`
              : "Aucune offre en ligne pour vos métiers. Renseignez votre adresse dans votre profil pour des suggestions près de chez vous."
          }
          action={
            <Button asChild className="rounded-full">
              <Link href="/jobs">Voir toutes les offres</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} href={`/jobs/${job.id}`} />
          ))}
        </div>
      )}
    </div>
  );
}
