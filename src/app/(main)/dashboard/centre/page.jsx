"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarPlus,
  Check,
  CircleCheck,
  CreditCard,
  FileWarning,
  Inbox,
  Lock,
  MessageSquare,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";

import { LiveDateTime, useNow } from "@/app/(main)/dashboard/_components/live-clock";
import { LogoMark } from "@/app/(main)/dashboard/_components/logo-uploader";
import {
  ListGroup,
  ListRow,
  Meter,
  PageSkeleton,
  SectionTitle,
  Stat,
  StatusBanner,
  StatusPill,
  Surface,
} from "@/app/(main)/dashboard/_components/space-ui";
import { TodoList } from "@/app/(main)/dashboard/_components/todo-list";
import { Button } from "@/components/ui/button";
import { getCenterPlan } from "@/constants/centerPlans";
import { greeting } from "@/lib/greeting";
import { supabase } from "@/lib/supabase/supabaseClient";
import { currentUserId, formatSessionDates, upcomingSessions } from "@/lib/training/catalog";
import {
  CENTER_DOCUMENTS,
  centerBanner,
  countPendingCenterDocuments,
  countVerifiedCenterDocuments,
  fetchMyCenter,
  isCenterVerified,
} from "@/lib/training/center";
import { CENTER_STATUS } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import { centerDocStatus, DocChecklist } from "./_components/center-docs-ui";
import { CenterStats } from "./_components/center-stats";

/*
 * Accueil du centre, sur le modèle des accueils entreprise et candidat :
 * salutation, ce qui attend une action (« À faire »), chiffres clés, prochaines
 * sessions, abonnement et documents à côté, puis le pense-bête. Centre non
 * validé : parcours de validation en trois étapes.
 */

const TONE = {
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  danger: "bg-red-500/10 text-red-600 dark:text-red-400",
  primary: "bg-primary/10 text-primary",
  info: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
};

const linkClass = "font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60";
const listClass =
  "overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>li+li]:border-border/60 [&>li+li]:border-t";

/** Une action à faire : icône colorée, texte, flèche ; tout le bloc est cliquable. */
function TaskRow({ href, icon: Icon, tone = "primary", title, text }) {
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
          {text && <span className="mt-0.5 block truncate text-muted-foreground text-sm">{text}</span>}
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Pavé date d'une session : jour en grand, mois abrégé. */
function DateTile({ date }) {
  const d = new Date(`${date}T00:00:00`);
  return (
    <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 text-primary leading-none">
      <span className="font-semibold text-[1.0625rem] tabular-nums">{d.getDate()}</span>
      <span className="mt-0.5 font-medium text-[0.625rem] uppercase tracking-[0.04em]">
        {d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}
      </span>
    </span>
  );
}

/** Accueil d'un centre de formation : ce qu'il y a à faire maintenant. */
export default function CenterHomePage() {
  const [data, setData] = useState(null);
  const now = useNow();

  useEffect(() => {
    async function load() {
      const userId = await currentUserId();
      const [
        { center, documents },
        { data: usageRows },
        { count },
        { data: trainings },
        { count: unread },
        { count: applications },
      ] = await Promise.all([
        fetchMyCenter(),
        supabase.rpc("center_subscription_usage"),
        // La RLS limite aux réservations des sessions du centre
        supabase
          .from("training_bookings")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        // Filtre sur le centre obligatoire : les formations publiées de tous les centres sont lisibles
        supabase
          .from("trainings")
          .select("id, title, training_sessions(id, start_date, end_date, capacity, seats_taken, status)")
          .eq("center_id", userId)
          .eq("status", "published"),
        // Messages des inscrits non lus (RLS : conversations des réservations du centre)
        supabase
          .from("training_booking_messages")
          .select("id", { count: "exact", head: true })
          .neq("sender_id", userId)
          .eq("is_read", false),
        // Candidatures de formateurs à examiner, sur les offres du centre
        supabase
          .from("trainer_job_applications")
          .select("id, trainer_job_offers!inner(center_id)", { count: "exact", head: true })
          .eq("status", "applied")
          .eq("trainer_job_offers.center_id", userId),
      ]);
      setData({
        center,
        documents,
        usage: Array.isArray(usageRows) ? usageRows[0] : usageRows,
        pendingBookings: count ?? 0,
        trainings: trainings ?? [],
        unread: unread ?? 0,
        applications: applications ?? 0,
      });
    }
    load();
  }, []);

  if (!data) return <PageSkeleton />;

  const { center, documents, usage, pendingBookings, trainings, unread, applications } = data;
  const verified = isCenterVerified(center);
  const plan = getCenterPlan(usage?.plan ?? center?.subscription_status);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/dashboard/centre/profil"
            aria-label="Mon centre"
            className="shrink-0 rounded-[22%] outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogoMark url={center?.logo_url} name={center?.name} className="size-14" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">
              {greeting(now ?? new Date())}
              {center?.name ? `, ${center.name}` : ""}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-sm">
              <LiveDateTime now={now} />
              <span aria-hidden="true">·</span>
              {verified ? (
                <Link href="/dashboard/abonnement-centre" className="transition-colors hover:text-foreground">
                  Offre {plan.label}
                </Link>
              ) : (
                <StatusPill map={CENTER_STATUS} status={center?.status} />
              )}
            </p>
          </div>
        </div>
        {verified && (
          <Button asChild className="shrink-0 rounded-full">
            <Link href="/dashboard/centre/formations?nouvelle=1">
              <Plus className="mr-1.5 size-4" aria-hidden="true" />
              Nouvelle formation
            </Link>
          </Button>
        )}
      </header>
      {verified ? (
        <VerifiedHome
          center={center}
          documents={documents}
          usage={usage}
          plan={plan}
          pendingBookings={pendingBookings}
          trainings={trainings}
          unread={unread}
          applications={applications}
        />
      ) : (
        <Onboarding center={center} documents={documents} />
      )}
    </div>
  );
}

// ─── Centre non validé : parcours de validation ─────────────────────────────

function Onboarding({ center, documents }) {
  const banner = centerBanner(center, documents);
  const sent = countVerifiedCenterDocuments(documents) + countPendingCenterDocuments(documents);
  const total = CENTER_DOCUMENTS.length;
  const profileDone = Boolean(center?.name && center?.siret && center?.nda_number && center?.city);
  const docsDone = sent === total;
  const blocked = center?.status === "rejected" || center?.status === "suspended";

  const steps = [
    {
      title: "Votre fiche centre",
      description: profileDone
        ? "Nom, SIRET, NDA et adresse renseignés."
        : "Complétez le SIRET, le NDA et l'adresse du centre.",
      done: profileDone,
      href: "/dashboard/centre/profil",
      cta: profileDone ? "Modifier" : "Compléter",
    },
    {
      title: "Vos documents légaux",
      description: docsDone
        ? "Les 4 documents ont été envoyés."
        : `${sent} sur ${total} envoyés : NDA, K-BIS, URSSAF et RC PRO.`,
      done: docsDone,
      href: "/dashboard/centre/documents",
      cta: docsDone ? "Voir" : "Envoyer",
    },
    {
      title: "Vérification par WeSafe",
      description: blocked
        ? banner.message
        : docsDone
          ? "Notre équipe vérifie votre dossier. Vous serez prévenu dès la validation."
          : "Elle commence dès que vos 4 documents sont envoyés.",
      done: false,
      current: docsDone && !blocked,
    },
  ];
  const firstTodo = steps.findIndex((s) => !s.done);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-6">
        {blocked && <StatusBanner banner={banner} />}

        <Surface
          title="Faites valider votre centre"
          description="Trois étapes avant de publier vos formations et de recevoir des réservations."
        >
          <ol className="flex flex-col">
            {steps.map((step, i) => (
              <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
                {/* Fil qui relie les étapes */}
                {i < steps.length - 1 && (
                  <span
                    className={cn(
                      "absolute top-8 bottom-0 left-[0.9375rem] w-px",
                      step.done ? "bg-primary/40" : "bg-border",
                    )}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    "relative flex size-8 shrink-0 items-center justify-center rounded-full font-semibold text-sm",
                    step.done
                      ? "bg-primary text-primary-foreground"
                      : i === firstTodo || step.current
                        ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {step.done ? <Check className="size-4" aria-label="Terminé" /> : i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3 pt-1">
                  <div className="min-w-0 max-w-md">
                    <p className="font-medium">{step.title}</p>
                    <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">{step.description}</p>
                  </div>
                  {step.href && (
                    <Button
                      asChild
                      size="sm"
                      variant={i === firstTodo ? "default" : "outline"}
                      className="rounded-full"
                    >
                      <Link href={step.href}>
                        {step.cta}
                        {i === firstTodo && <ArrowRight className="ml-1 size-3.5" aria-hidden="true" />}
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Surface>

        <div className="flex flex-col gap-3">
          <SectionTitle>Ensuite, vous pourrez</SectionTitle>
          <ListGroup>
            {[
              { icon: BookOpen, title: "Publier vos formations", subtitle: "Et programmer leurs sessions" },
              { icon: Inbox, title: "Recevoir des réservations", subtitle: "Des candidats WeSafe près de chez vous" },
              { icon: Users, title: "Rattacher vos formateurs", subtitle: "Et les assigner à vos sessions" },
              { icon: Briefcase, title: "Recruter des formateurs", subtitle: "Avec l'offre Premium" },
            ].map((row) => (
              <ListRow
                key={row.title}
                {...row}
                iconTone="bg-muted text-muted-foreground"
                trailing={<Lock className="size-3.5 text-muted-foreground" aria-label="Après validation" />}
              />
            ))}
          </ListGroup>
        </div>
      </div>

      <aside className="flex flex-col gap-6">
        <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold tracking-[-0.01em]">Documents légaux</h2>
            <Link href="/dashboard/centre/documents" className={linkClass}>
              {sent === total ? "Voir" : "Envoyer"}
            </Link>
          </div>
          <DocChecklist documents={documents} hrefFor={(code) => `/dashboard/centre/documents#${code}`} />
        </section>
        <TodoList />
        <p className="px-1 text-muted-foreground text-xs leading-relaxed">
          Votre centre démarre avec l'offre Standard, gratuite.{" "}
          <Link
            href="/dashboard/abonnement-centre"
            className="font-medium text-foreground underline underline-offset-2"
          >
            Voir les offres
          </Link>
        </p>
      </aside>
    </div>
  );
}

// ─── Centre validé : activité ───────────────────────────────────────────────

function VerifiedHome({ center, documents, usage, plan, pendingBookings, trainings, unread, applications }) {
  const banner = centerBanner(center, documents);

  const sessions = trainings
    .flatMap((t) => upcomingSessions(t.training_sessions).map((s) => ({ ...s, training: t })))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const capacity = sessions.reduce((n, s) => n + (s.capacity || 0), 0);
  const taken = sessions.reduce((n, s) => n + (s.seats_taken || 0), 0);
  const fill = capacity ? Math.round((taken / capacity) * 100) : null;
  const docsOk = countVerifiedCenterDocuments(documents) === CENTER_DOCUMENTS.length;
  const docsToRenew = CENTER_DOCUMENTS.filter((d) =>
    ["missing", "rejected", "expired"].includes(centerDocStatus(documents, d.code)),
  );

  const tasks = [];
  if (docsToRenew.length)
    tasks.push(
      <TaskRow
        key="docs"
        href={`/dashboard/centre/documents#${docsToRenew[0].code}`}
        icon={FileWarning}
        tone="danger"
        title={docsToRenew.length > 1 ? `${docsToRenew.length} documents à renouveler` : "Un document à renouveler"}
        text={`${docsToRenew.map((d) => d.shortLabel).join(", ")} : vos formations restent masquées sans document valide.`}
      />,
    );
  if (pendingBookings)
    tasks.push(
      <TaskRow
        key="bookings"
        href="/dashboard/centre/reservations"
        icon={Inbox}
        tone="warning"
        title={pendingBookings > 1 ? `${pendingBookings} demandes d'inscription` : "Une demande d'inscription"}
        text="Confirmez ou refusez les réservations en attente."
      />,
    );
  if (unread)
    tasks.push(
      <TaskRow
        key="messages"
        href="/dashboard/centre/reservations"
        icon={MessageSquare}
        title={unread > 1 ? `${unread} messages non lus` : "Un message non lu"}
        text="Des inscrits vous ont écrit."
      />,
    );
  if (applications)
    tasks.push(
      <TaskRow
        key="applications"
        href="/dashboard/centre/recrutement"
        icon={Briefcase}
        tone="info"
        title={applications > 1 ? `${applications} candidatures de formateurs` : "Une candidature de formateur"}
        text="À examiner dans Recrutement."
      />,
    );
  if (!sessions.length)
    tasks.push(
      <TaskRow
        key="sessions"
        href="/dashboard/centre/formations"
        icon={CalendarPlus}
        title="Aucune session à venir"
        text="Programmez une session pour apparaître dans le catalogue."
      />,
    );

  return (
    <div className="flex flex-col gap-8">
      {/* Bandeau seulement s'il y a quelque chose à signaler (le renouvellement est déjà dans « À faire ») */}
      {banner.tone !== "success" && !docsToRenew.length && <StatusBanner banner={banner} />}

      <section className="flex flex-col gap-3" aria-label="À faire">
        <SectionTitle>À faire</SectionTitle>
        {tasks.length ? (
          <ul className={listClass}>{tasks}</ul>
        ) : (
          <div className="flex items-center gap-3.5 rounded-2xl bg-green-500/8 p-4 ring-1 ring-green-600/15 ring-inset dark:ring-green-400/20">
            <CircleCheck className="size-6 shrink-0 text-green-600 dark:text-green-400" aria-hidden="true" />
            <div>
              <p className="font-semibold">Tout est à jour</p>
              <p className="text-muted-foreground text-sm">Aucune demande, aucun message ni candidature en attente.</p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat
          label="Demandes à traiter"
          value={pendingBookings}
          detail={pendingBookings ? "Réservations en attente" : "Tout est à jour"}
          href="/dashboard/centre/reservations"
          tone={pendingBookings ? "warning" : undefined}
        />
        <Stat
          label="Sessions à venir"
          value={sessions.length}
          detail={
            sessions[0]
              ? `Prochaine : ${formatSessionDates(sessions[0].start_date, sessions[0].end_date)}`
              : "Aucune programmée"
          }
          href="/dashboard/centre/formations"
        />
        <Stat
          label="Remplissage"
          value={fill == null ? "—" : `${fill} %`}
          detail={capacity ? `${taken} places réservées sur ${capacity}` : "Sur vos sessions à venir"}
        />
        <Stat
          label="Formateurs"
          value={usage?.active_trainers ?? "—"}
          detail={
            usage?.max_trainers != null ? `Sur ${usage.max_trainers} avec l'offre ${plan.label}` : `Offre ${plan.label}`
          }
          href="/dashboard/centre/formateurs"
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="flex min-w-0 flex-col gap-3">
          <SectionTitle
            action={
              <Link href="/dashboard/centre/formations" className={linkClass}>
                Mes formations
              </Link>
            }
          >
            Prochaines sessions
          </SectionTitle>
          {sessions.length ? (
            <ul className={listClass}>
              {sessions.slice(0, 5).map((s) => {
                const full = s.capacity && s.seats_taken >= s.capacity;
                return (
                  <li key={s.id}>
                    <Link
                      href={`/dashboard/centre/formations/${s.training.id}`}
                      className="flex items-center gap-3.5 px-4 py-3 outline-none transition-colors duration-200 hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
                    >
                      <DateTile date={s.start_date} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-[0.9375rem]">{s.training.title}</span>
                        <span className="block truncate text-muted-foreground text-sm">
                          {formatSessionDates(s.start_date, s.end_date)}
                        </span>
                      </span>
                      <span className="flex w-24 shrink-0 flex-col items-end gap-1.5">
                        <span
                          className={cn(
                            "text-xs tabular-nums",
                            full ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground",
                          )}
                        >
                          {full ? "Complet" : `${s.seats_taken}/${s.capacity} inscrits`}
                        </span>
                        <Meter
                          value={s.seats_taken}
                          max={s.capacity}
                          label={`Places réservées pour ${s.training.title}`}
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Link
              href="/dashboard/centre/formations"
              className="flex items-center gap-3 rounded-2xl border-2 border-border/70 border-dashed p-4 outline-none transition-colors hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-muted"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <CalendarPlus className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-medium text-[0.9375rem]">Programmer une session</span>
                <span className="block text-muted-foreground text-sm">
                  Vos formations apparaissent dans le catalogue dès qu&apos;une session est ouverte.
                </span>
              </span>
            </Link>
          )}
        </section>

        <aside className="flex flex-col gap-6">
          <Link
            href="/dashboard/abonnement-centre"
            className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-xs outline-none transition-colors duration-200 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring active:bg-muted active:duration-0"
          >
            <span className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                <CreditCard className="size-[1.125rem]" aria-hidden="true" />
              </span>
              <span className="flex-1">
                <span className="block text-muted-foreground text-xs">Votre offre</span>
                <span className="block font-semibold">{plan.label}</span>
              </span>
              <ArrowRight className="size-4 text-muted-foreground/70" aria-hidden="true" />
            </span>
            {usage && (
              <span className="flex flex-col gap-3">
                <Quota label="Sessions actives" value={usage.active_sessions} max={usage.max_sessions} />
                <Quota label="Formateurs" value={usage.active_trainers} max={usage.max_trainers} />
                {usage.max_trainer_offers != null && (
                  <Quota
                    label="Offres de formateur (30 j)"
                    value={usage.trainer_offers_30d ?? 0}
                    max={usage.max_trainer_offers}
                  />
                )}
              </span>
            )}
          </Link>

          <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <h2 className="inline-flex items-center gap-2 font-semibold tracking-[-0.01em]">
                Documents légaux
                {docsOk && (
                  <ShieldCheck className="size-4 text-green-600 dark:text-green-400" aria-label="Tous validés" />
                )}
              </h2>
              <Link href="/dashboard/centre/documents" className={linkClass}>
                {docsToRenew.length ? "Renouveler" : "Voir"}
              </Link>
            </div>
            <DocChecklist documents={documents} hrefFor={(code) => `/dashboard/centre/documents#${code}`} />
          </section>

          <TodoList />
        </aside>
      </div>

      {/* Offres Plus et Premium ; en Standard, encart vers les offres */}
      <CenterStats centerId={center.id} plan={usage?.plan ?? center?.subscription_status} />
    </div>
  );
}

function Quota({ label, value, max }) {
  return (
    <span className="flex flex-col gap-1.5">
      <span className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums">
          {value}
          {max != null ? ` / ${max}` : ""}
        </span>
      </span>
      {max != null && <Meter value={value} max={max} label={label} />}
    </span>
  );
}
