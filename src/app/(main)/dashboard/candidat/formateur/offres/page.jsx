"use client";

import { useEffect, useState } from "react";

import { Briefcase } from "lucide-react";

import { currentCandidateId } from "@/lib/candidate/candidate";
import { fetchTrainerOffers } from "@/lib/candidate/trainer";
import { contractLabel, locationLabel, TRAINER_APPLICATION_STATUS } from "@/lib/training/catalog";
import { formatDate } from "@/lib/training/training";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusPill,
} from "../../../_components/space-ui";

/*
 * Offres de formateur publiées par les centres (miroir de
 * wesafe-app/app/trainerjoboffers.jsx), avec les candidatures du candidat.
 */

const place = (o) => (o.location_type === "remote" ? locationLabel("remote") : o.city || o.training_centers?.city);

export default function TrainerOffersPage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setData(await fetchTrainerOffers(await currentCandidateId()));
      } catch (e) {
        console.error("[formateur] offres :", e);
        setFailed(true);
      }
    })();
  }, []);

  const back = { href: "/dashboard/candidat/formateur", label: "Espace formateur" };
  if (failed)
    return (
      <PageHeader
        back={back}
        title="Offres de formateur"
        description="Impossible de charger les offres. Vérifiez votre connexion puis rechargez la page."
      />
    );
  if (!data) return <PageSkeleton />;

  const lastByOffer = new Map();
  for (const a of data.applications) if (!lastByOffer.has(a.offer_id)) lastByOffer.set(a.offer_id, a);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={back}
        title="Offres de formateur"
        description="Les centres de formation qui recrutent des formateurs. Postulez en un clic : le centre voit votre profil formateur."
      />
      {data.offers.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Aucune offre pour le moment"
          description="Les offres des centres apparaîtront ici dès leur publication."
        />
      ) : (
        <section className="flex flex-col gap-3">
          <SectionTitle>{`${data.offers.length} offre${data.offers.length > 1 ? "s" : ""}`}</SectionTitle>
          <ListGroup>
            {data.offers.map((o) => {
              const mine = lastByOffer.get(o.id);
              return (
                <ListRow
                  key={o.id}
                  href={`/dashboard/candidat/formateur/offres/${o.id}`}
                  icon={Briefcase}
                  title={o.title}
                  subtitle={[o.training_centers?.name, place(o), contractLabel(o.contract_type), o.pay]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    mine ? (
                      <StatusPill map={TRAINER_APPLICATION_STATUS} status={mine.status} />
                    ) : o.published_at ? (
                      <span className="hidden shrink-0 text-muted-foreground text-xs sm:inline">
                        {formatDate(o.published_at)}
                      </span>
                    ) : null
                  }
                />
              );
            })}
          </ListGroup>
        </section>
      )}
    </div>
  );
}
