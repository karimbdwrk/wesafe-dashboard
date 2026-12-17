"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  CreditCard,
  Inbox,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";

import { LiveDateTime, useNow } from "@/app/(main)/dashboard/_components/live-clock";
import { LogoMark } from "@/app/(main)/dashboard/_components/logo-uploader";
import {
  ListGroup,
  ListRow,
  Meter,
  PageHeader,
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
import { supabase } from "@/lib/supabase/supabaseClient";
import { currentUserId, formatSessionDates, upcomingSessions } from "@/lib/training/catalog";
import {
  CENTER_DOCUMENTS,
  centerBanner,
  countPendingCenterDocuments,
  countVerifiedCenterDocuments,
  fetchMyCenter,
  getCurrentCenterDocument,
  isCenterVerified,
} from "@/lib/training/center";
import { CENTER_STATUS, DOCUMENT_STATUS } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import { CenterStats } from "./_components/center-stats";

const DOC_STATUS = { ...DOCUMENT_STATUS, missing: { label: "À envoyer", className: "bg-primary/10 text-primary" } };

/** Accueil d'un centre de formation : ce qu'il y a à faire maintenant. */
export default function CenterHomePage() {
  const [data, setData] = useState(null);
  const now = useNow();

  useEffect(() => {
    async function load() {
      const userId = await currentUserId();
      const [{ center, documents }, { data: usageRows }, { count }, { data: trainings }] = await Promise.all([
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
      ]);
      setData({
        center,
        documents,
        usage: Array.isArray(usageRows) ? usageRows[0] : usageRows,
        pendingBookings: count ?? 0,
        trainings: trainings ?? [],
      });
    }
    load();
  }, []);

  if (!data) return <PageSkeleton />;

  const { center, documents, usage, pendingBookings, trainings } = data;
  const verified = isCenterVerified(center);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        leading={
          <Link
            href="/dashboard/centre/profil"
            aria-label="Modifier le logo"
            className="rounded-[22%] active:opacity-70"
          >
            <LogoMark url={center?.logo_url} name={center?.name} className="size-14" />
          </Link>
        }
        title={center?.name || "Mon centre"}
        meta={<StatusPill map={CENTER_STATUS} status={center?.status} />}
        description={
          <>
            <LiveDateTime now={now} />
            <span className="block sm:inline">
              <span className="hidden px-1.5 text-muted-foreground/60 sm:inline" aria-hidden="true">
                ·
              </span>
              {verified ? "Voici ce qui se passe dans votre centre." : "Bienvenue sur WeSafe."}
            </span>
          </>
        }
      />
      {verified ? (
        <VerifiedHome
          center={center}
          documents={documents}
          usage={usage}
          pendingBookings={pendingBookings}
          trainings={trainings}
        />
      ) : (
        <Onboarding center={center} documents={documents} />
      )}
      {/* Pense-bête du centre */}
      <TodoList />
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

      <aside className="flex flex-col gap-3">
        <SectionTitle>Documents légaux</SectionTitle>
        <DocumentsList documents={documents} />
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

function DocumentsList({ documents }) {
  return (
    <ListGroup>
      {CENTER_DOCUMENTS.map((def) => {
        const doc = getCurrentCenterDocument(documents, def.code);
        return (
          <ListRow
            key={def.code}
            href={`/dashboard/centre/documents#${def.code}`}
            title={def.shortLabel ?? def.label}
            trailing={<StatusPill map={DOC_STATUS} status={doc?.status ?? "missing"} />}
            className="py-3"
          />
        );
      })}
    </ListGroup>
  );
}

// ─── Centre validé : activité ───────────────────────────────────────────────

function VerifiedHome({ center, documents, usage, pendingBookings, trainings }) {
  const banner = centerBanner(center, documents);
  const plan = getCenterPlan(usage?.plan ?? center?.subscription_status);

  const sessions = trainings
    .flatMap((t) => upcomingSessions(t.training_sessions).map((s) => ({ ...s, training: t })))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const capacity = sessions.reduce((n, s) => n + (s.capacity || 0), 0);
  const taken = sessions.reduce((n, s) => n + (s.seats_taken || 0), 0);
  const fill = capacity ? Math.round((taken / capacity) * 100) : null;
  const docsOk = countVerifiedCenterDocuments(documents) === CENTER_DOCUMENTS.length;

  return (
    <div className="flex flex-col gap-8">
      {/* Un document expiré masque les formations : on ne le montre que s'il y a quelque chose à faire */}
      {banner.tone !== "success" && (
        <StatusBanner
          banner={banner}
          action={
            <Button asChild size="sm" variant="outline" className="rounded-full">
              <Link href="/dashboard/centre/documents">Mes documents</Link>
            </Button>
          }
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-3">
          <SectionTitle
            action={
              <Link href="/dashboard/centre/formations" className="text-primary text-sm hover:underline">
                Toutes les formations
              </Link>
            }
          >
            Prochaines sessions
          </SectionTitle>
          {sessions.length ? (
            <ListGroup>
              {sessions.slice(0, 5).map((s) => (
                <ListRow
                  key={s.id}
                  href={`/dashboard/centre/formations/${s.training.id}`}
                  icon={BookOpen}
                  title={s.training.title}
                  subtitle={formatSessionDates(s.start_date, s.end_date)}
                  trailing={
                    <span className="hidden w-28 shrink-0 flex-col items-end gap-1.5 sm:flex">
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {s.seats_taken}/{s.capacity} inscrits
                      </span>
                      <Meter
                        value={s.seats_taken}
                        max={s.capacity}
                        label={`Places réservées pour ${s.training.title}`}
                      />
                    </span>
                  }
                />
              ))}
            </ListGroup>
          ) : (
            <Surface>
              <div className="flex flex-col items-start gap-3">
                <p className="text-muted-foreground text-sm">
                  Aucune session à venir. Programmez-en une pour apparaître dans le catalogue.
                </p>
                <Button asChild size="sm" className="rounded-full">
                  <Link href="/dashboard/centre/formations">Programmer une session</Link>
                </Button>
              </div>
            </Surface>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <SectionTitle>Abonnement</SectionTitle>
            <Link
              href="/dashboard/abonnement-centre"
              className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition-colors duration-200 hover:bg-muted/40 active:bg-muted active:duration-0"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                  <CreditCard className="size-[1.125rem]" aria-hidden="true" />
                </span>
                <span className="font-medium">Offre {plan.label}</span>
              </span>
              {usage && (
                <span className="flex flex-col gap-3">
                  <Quota label="Sessions actives" value={usage.active_sessions} max={usage.max_sessions} />
                  <Quota label="Formateurs" value={usage.active_trainers} max={usage.max_trainers} />
                </span>
              )}
            </Link>
          </div>

          <div className="flex flex-col gap-3">
            <SectionTitle>
              <span className="inline-flex items-center gap-2">
                Documents légaux
                {docsOk && (
                  <ShieldCheck className="size-4 text-green-600 dark:text-green-400" aria-label="Tous validés" />
                )}
              </span>
            </SectionTitle>
            <DocumentsList documents={documents} />
          </div>

          <ListGroup>
            <ListRow href="/dashboard/centre/profil" icon={Building2} title="Fiche du centre" className="py-3" />
            <ListRow
              href="/dashboard/centre/recrutement"
              icon={Briefcase}
              title="Recruter des formateurs"
              subtitle={
                usage?.max_trainer_offers != null
                  ? `${usage.trainer_offers_30d ?? 0}/${usage.max_trainer_offers} offres sur 30 jours`
                  : undefined
              }
              className="py-3"
            />
          </ListGroup>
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
