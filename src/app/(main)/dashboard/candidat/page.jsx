"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { Briefcase, ClipboardList, FileText, GraduationCap, Presentation, Search, UserCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  applicationNeedsAction,
  currentCandidateId,
  fetchMyApplications,
  fetchMyBookings,
  fetchMyProfile,
  isApplicationOpen,
} from "@/lib/candidate/candidate";
import { greeting } from "@/lib/greeting";
import { formatSessionDates, todayISO } from "@/lib/training/catalog";

import { ListGroup, ListRow, PageHeader, PageSkeleton, SectionTitle, Stat, StatusPill } from "../_components/space-ui";
import { AppOnlyNote } from "./_components/app-only-note";

export default function CandidateHomePage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const id = await currentCandidateId();
        const [applications, bookings, me] = await Promise.all([
          fetchMyApplications(id),
          fetchMyBookings(id),
          fetchMyProfile(id),
        ]);
        setData({ applications, bookings, profile: me.profile });
      } catch (e) {
        console.error("[candidat] accueil :", e);
        setFailed(true);
      }
    })();
  }, []);

  if (failed) {
    return (
      <PageHeader
        title="Mon espace"
        description="Impossible de charger votre espace. Vérifiez votre connexion puis rechargez la page."
      />
    );
  }
  if (!data) return <PageSkeleton />;

  const { applications, bookings, profile } = data;
  const open = applications.filter((a) => isApplicationOpen(a.current_status));
  const toSign = applications.filter((a) => applicationNeedsAction(a.current_status));
  const today = todayISO();
  const upcoming = bookings.filter(
    (b) => ["pending", "confirmed"].includes(b.status) && (b.training_sessions?.end_date ?? "") >= today,
  );
  const recent = applications.slice(0, 4);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`${greeting()}${profile?.firstname ? `, ${profile.firstname}` : ""}`}
        description="Suivez vos candidatures et vos formations. Postuler, échanger avec les recruteurs et signer vos contrats se fait dans l'app WeSafe."
        actions={
          <Button asChild className="rounded-full">
            <Link href="/jobs">
              <Search className="mr-1.5 size-4" aria-hidden="true" />
              Voir les offres
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Candidatures en cours" value={open.length} href="/dashboard/candidat/candidatures" />
        <Stat
          label="Contrats à signer"
          value={toSign.length}
          tone={toSign.length ? "warning" : undefined}
          detail={toSign.length ? "À signer dans l'app" : undefined}
          href="/dashboard/candidat/candidatures"
        />
        <Stat label="Formations à venir" value={upcoming.length} href="/dashboard/candidat/formations" />
      </div>

      <div className="flex flex-col gap-3">
        <SectionTitle
          action={
            applications.length > 0 && (
              <Link href="/dashboard/candidat/candidatures" className="text-primary text-sm hover:underline">
                Tout voir
              </Link>
            )
          }
        >
          Dernières candidatures
        </SectionTitle>
        {recent.length === 0 ? (
          <ListGroup>
            <ListRow
              href="/jobs"
              icon={Briefcase}
              title="Aucune candidature pour l'instant"
              subtitle="Parcourez les offres d'agent de sécurité, SSIAP, cynophile… près de chez vous."
            />
          </ListGroup>
        ) : (
          <ListGroup>
            {recent.map((a) => (
              <ListRow
                key={a.id}
                href={`/dashboard/candidat/candidatures/${a.id}`}
                icon={ClipboardList}
                title={a.jobs?.title ?? "Offre supprimée"}
                subtitle={[a.companies?.name, a.jobs?.city].filter(Boolean).join(" · ")}
                trailing={<StatusPill map={APPLICATION_STATUS} status={a.current_status ?? "applied"} />}
              />
            ))}
          </ListGroup>
        )}
      </div>

      {upcoming.length > 0 && (
        <div className="flex flex-col gap-3">
          <SectionTitle>Prochaines formations</SectionTitle>
          <ListGroup>
            {upcoming.slice(0, 3).map((b) => {
              const s = b.training_sessions;
              return (
                <ListRow
                  key={b.id}
                  href="/dashboard/candidat/formations"
                  icon={GraduationCap}
                  title={s?.trainings?.title ?? "Formation"}
                  subtitle={[s && formatSessionDates(s.start_date, s.end_date), s?.trainings?.training_centers?.name]
                    .filter(Boolean)
                    .join(" · ")}
                />
              );
            })}
          </ListGroup>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <SectionTitle>Raccourcis</SectionTitle>
        <ListGroup>
          <ListRow
            href="/formations"
            icon={GraduationCap}
            title="Trouver une formation"
            subtitle="SSIAP, SST, APS, recyclages…"
          />
          <ListRow
            href="/dashboard/candidat/documents"
            icon={FileText}
            title="Mes documents"
            subtitle="Suivi de la vérification de votre dossier"
          />
          <ListRow
            href="/dashboard/candidat/formateur"
            icon={Presentation}
            title="Espace formateur"
            subtitle="Spécialités, justificatifs, centres et invitations"
          />
          <ListRow
            href="/dashboard/candidat/profil"
            icon={UserCircle}
            title="Mon profil"
            subtitle="Documents vérifiés, profil public et alertes"
          />
        </ListGroup>
      </div>

      <AppOnlyNote>Postulez en un geste, signez vos contrats et photographiez vos documents depuis l'app.</AppOnlyNote>
    </div>
  );
}
