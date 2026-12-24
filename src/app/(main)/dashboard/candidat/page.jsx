"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import {
  ArrowRight,
  Briefcase,
  CircleCheck,
  FileSignature,
  FileText,
  GraduationCap,
  MessageCircle,
  Presentation,
  Search,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";

import { LiveDateTime, useNow } from "@/app/(main)/dashboard/_components/live-clock";
import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  applicationNeedsAction,
  currentCandidateId,
  fetchMyApplications,
  fetchMyBookings,
  fetchMyProfile,
  isApplicationOpen,
  PROFILE_STATUS,
} from "@/lib/candidate/candidate";
import { candidateChecklist } from "@/lib/candidate/profile";
import { greeting } from "@/lib/greeting";
import { supabase } from "@/lib/supabase/supabaseClient";
import { formatSessionDates, todayISO } from "@/lib/training/catalog";
import { cn } from "@/lib/utils";

import { ListGroup, ListRow, Meter, PageSkeleton, SectionTitle, Stat, StatusPill } from "../_components/space-ui";
import { StepTrack } from "./candidatures/_components/application-ui";

/** Messages non lus des recruteurs, toutes candidatures confondues. */
async function countUnread(candidateId, applicationIds) {
  if (!applicationIds.length) return 0;
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .in("apply_id", applicationIds)
    .neq("sender_id", candidateId)
    .or("is_read.is.false,is_read.is.null");
  return count ?? 0;
}

const TONE = {
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  danger: "bg-red-500/10 text-red-600 dark:text-red-400",
  primary: "bg-primary/10 text-primary",
};

/** Une action à faire : icône colorée, texte, flèche ; tout le bloc est cliquable. */
function TaskRow({ href, icon: Icon, tone = "primary", title, text, children }) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3.5 px-4 py-3.5 outline-none transition-colors duration-200 [-webkit-tap-highlight-color:transparent] hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
      >
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", TONE[tone])}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-[0.9375rem] tracking-[-0.005em]">{title}</span>
          {text && <span className="mt-0.5 block text-muted-foreground text-sm">{text}</span>}
          {children}
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Pavé de date d'une session : jour en grand, mois en petit. */
function DateTile({ date }) {
  const d = new Date(`${date}T00:00:00`);
  return (
    <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 text-primary">
      <span className="font-semibold text-lg tabular-nums leading-none">{d.getDate()}</span>
      <span className="mt-0.5 font-medium text-[0.6875rem] uppercase tracking-wide">
        {d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}
      </span>
    </span>
  );
}

export default function CandidateHomePage() {
  const now = useNow();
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
        const unread = await countUnread(
          id,
          applications.map((a) => a.id),
        ).catch(() => 0);
        setData({ applications, bookings, profile: me.profile, documents: me.documents, unread });
      } catch (e) {
        console.error("[candidat] accueil :", e);
        setFailed(true);
      }
    })();
  }, []);

  if (failed) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-semibold text-[1.75rem] tracking-[-0.02em]">Mon espace</h1>
        <p className="text-muted-foreground text-sm">
          Impossible de charger votre espace. Vérifiez votre connexion puis rechargez la page.
        </p>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const { applications, bookings, profile, documents, unread } = data;
  const open = applications.filter((a) => isApplicationOpen(a.current_status));
  const toSign = applications.filter((a) => applicationNeedsAction(a.current_status));
  const today = todayISO();
  const upcoming = bookings
    .filter((b) => ["pending", "confirmed"].includes(b.status) && (b.training_sessions?.end_date ?? "") >= today)
    .sort((a, b) => String(a.training_sessions?.start_date).localeCompare(String(b.training_sessions?.start_date)));
  const recent = applications.slice(0, 4);

  const checklist = candidateChecklist(profile, documents);
  const done = checklist.filter((i) => i.done).length;
  const rejected = checklist.filter((i) => i.rejected && !i.done);
  const missing = checklist.filter((i) => !i.done && !i.rejected);

  // À faire, du plus urgent au moins urgent
  const tasks = [];
  if (toSign.length)
    tasks.push(
      <TaskRow
        key="sign"
        href={
          toSign.length === 1 ? `/dashboard/candidat/candidatures/${toSign[0].id}` : "/dashboard/candidat/candidatures"
        }
        icon={FileSignature}
        tone="warning"
        title={toSign.length > 1 ? `${toSign.length} contrats à signer` : "Un contrat à signer"}
        text={
          toSign.length === 1
            ? [toSign[0].jobs?.title, toSign[0].companies?.name].filter(Boolean).join(" · ")
            : "Relisez-les et signez avec le code reçu par email."
        }
      />,
    );
  if (rejected.length)
    tasks.push(
      <TaskRow
        key="rejected"
        href="/dashboard/candidat/documents"
        icon={XCircle}
        tone="danger"
        title={rejected.length > 1 ? `${rejected.length} documents refusés` : "Un document refusé"}
        text={`${rejected.map((i) => i.label).join(", ")} : à renvoyer.`}
      />,
    );
  if (unread)
    tasks.push(
      <TaskRow
        key="unread"
        href="/dashboard/candidat/messages"
        icon={MessageCircle}
        title={unread > 1 ? `${unread} messages non lus` : "Un message non lu"}
        text="Un recruteur vous a écrit."
      />,
    );
  if (missing.length)
    tasks.push(
      <TaskRow
        key="profile"
        href="/dashboard/candidat/profil"
        icon={UserRound}
        title={`Dossier complété à ${Math.round((done / checklist.length) * 100)} %`}
        text={`Reste : ${missing
          .slice(0, 3)
          .map((i) => i.label.toLowerCase())
          .join(", ")}${missing.length > 3 ? "…" : ""}`}
      >
        <Meter value={done} max={checklist.length} label="Dossier complété" goal className="mt-2 max-w-xs" />
      </TaskRow>,
    );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/dashboard/candidat/profil"
            aria-label="Mon profil"
            className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-lg text-primary transition-opacity active:opacity-70"
          >
            {profile?.avatar_url ? (
              // biome-ignore lint/performance/noImgElement: photo hébergée sur Supabase Storage
              <img src={profile.avatar_url} alt="" className="size-full object-cover" />
            ) : (
              [profile?.firstname, profile?.lastname]
                .filter(Boolean)
                .map((w) => w[0].toUpperCase())
                .join("") || "?"
            )}
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">
                {greeting()}
                {profile?.firstname ? `, ${profile.firstname}` : ""}
              </h1>
              <StatusPill map={PROFILE_STATUS} status={profile?.profile_status ?? "pending"} />
            </div>
            <p className="mt-1 text-muted-foreground text-sm">
              <LiveDateTime now={now} />
            </p>
          </div>
        </div>
        <Button asChild className="rounded-full">
          <Link href="/dashboard/candidat/offres">
            <Sparkles className="mr-1.5 size-4" aria-hidden="true" />
            Offres pour vous
          </Link>
        </Button>
      </header>

      <section className="flex flex-col gap-3" aria-label="À faire">
        <SectionTitle>À faire</SectionTitle>
        {tasks.length ? (
          <ul className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>li+li]:border-border/60 [&>li+li]:border-t">
            {tasks}
          </ul>
        ) : (
          <div className="flex items-center gap-3.5 rounded-2xl bg-green-500/8 p-4 ring-1 ring-green-600/15 ring-inset dark:ring-green-400/20">
            <CircleCheck className="size-6 shrink-0 text-green-600 dark:text-green-400" aria-hidden="true" />
            <div>
              <p className="font-semibold">Tout est à jour</p>
              <p className="text-muted-foreground text-sm">Aucun contrat, message ou document en attente de vous.</p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Candidatures en cours" value={open.length} href="/dashboard/candidat/candidatures" />
        <Stat
          label="Contrats à signer"
          value={toSign.length}
          tone={toSign.length ? "warning" : undefined}
          href="/dashboard/candidat/candidatures"
        />
        <Stat label="Formations à venir" value={upcoming.length} href="/dashboard/candidat/formations" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="flex min-w-0 flex-col gap-3">
          <SectionTitle
            action={
              applications.length > 0 && (
                <Link
                  href="/dashboard/candidat/candidatures"
                  className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  Tout voir
                </Link>
              )
            }
          >
            Dernières candidatures
          </SectionTitle>
          {recent.length === 0 ? (
            <Link
              href="/dashboard/candidat/offres"
              className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 py-10 text-center outline-none transition-[background-color,transform] duration-150 hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.99]"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Briefcase className="size-6" aria-hidden="true" />
              </span>
              <span className="mt-1 font-semibold">Aucune candidature pour l'instant</span>
              <span className="max-w-sm text-muted-foreground text-sm">
                Découvrez les offres qui correspondent à vos cartes et diplômes, près de chez vous.
              </span>
            </Link>
          ) : (
            <ListGroup>
              {recent.map((a) => (
                <ListRow
                  key={a.id}
                  href={`/dashboard/candidat/candidatures/${a.id}`}
                  icon={Briefcase}
                  iconTone={
                    applicationNeedsAction(a.current_status)
                      ? TONE.warning
                      : a.current_status === "rejected"
                        ? "bg-muted text-muted-foreground"
                        : undefined
                  }
                  title={a.jobs?.title ?? "Offre supprimée"}
                  subtitle={[a.companies?.name, a.jobs?.city].filter(Boolean).join(" · ")}
                >
                  <span className="mt-1.5 flex items-center gap-2">
                    <StatusPill map={APPLICATION_STATUS} status={a.current_status ?? "applied"} />
                  </span>
                  <StepTrack
                    status={a.current_status ?? "applied"}
                    hasContract={(a.contracts ?? []).length > 0}
                    className="mt-2"
                  />
                </ListRow>
              ))}
            </ListGroup>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <Link
                  href="/formations"
                  className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  Trouver
                </Link>
              }
            >
              Prochaines formations
            </SectionTitle>
            <ListGroup>
              {upcoming.length === 0 ? (
                <ListRow
                  href="/formations"
                  icon={GraduationCap}
                  title="Aucune formation prévue"
                  subtitle="SSIAP, SST, APS, recyclages…"
                />
              ) : (
                upcoming.slice(0, 3).map((b) => {
                  const s = b.training_sessions;
                  return (
                    <li key={b.id}>
                      <Link
                        href="/dashboard/candidat/formations"
                        className="flex items-center gap-3.5 px-4 py-3.5 outline-none transition-colors duration-200 hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
                      >
                        {s?.start_date ? <DateTile date={s.start_date} /> : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-[0.9375rem]">
                            {s?.trainings?.title ?? "Formation"}
                          </span>
                          <span className="block truncate text-muted-foreground text-sm">
                            {[s && formatSessionDates(s.start_date, s.end_date), s?.trainings?.training_centers?.name]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {b.status === "pending" && (
                            <span className="mt-0.5 block text-amber-600 text-xs dark:text-amber-400">
                              En attente de confirmation du centre
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })
              )}
            </ListGroup>
          </section>

          <section className="flex flex-col gap-3">
            <SectionTitle>Raccourcis</SectionTitle>
            <ListGroup>
              <ListRow href="/jobs" icon={Search} title="Toutes les offres" />
              <ListRow href="/dashboard/candidat/documents" icon={FileText} title="Mes documents" />
              <ListRow href="/dashboard/candidat/cv" icon={Briefcase} title="Mon CV" />
              <ListRow href="/dashboard/candidat/formateur" icon={Presentation} title="Espace formateur" />
            </ListGroup>
          </section>
        </div>
      </div>
    </div>
  );
}
