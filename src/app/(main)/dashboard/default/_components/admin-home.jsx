"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import {
  Building2,
  Check,
  FileText,
  GraduationCap,
  IdCard,
  MessageSquare,
  School,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { LiveDateTime, useNow } from "@/app/(main)/dashboard/_components/live-clock";
import {
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  Pill,
  SectionTitle,
  Stat,
} from "@/app/(main)/dashboard/_components/space-ui";
import { TodoList } from "@/app/(main)/dashboard/_components/todo-list";
import { revenueCategory, sumRevenue } from "@/app/(main)/dashboard/finance/_components/revenue";
import { countPendingProfiles, PENDING_COMPANY_FIELDS, pendingOrFilter, pendingUsersHref } from "@/lib/admin/pending";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { greeting } from "@/lib/greeting";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

// ─── Données ─────────────────────────────────────────────────────────────────

const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const euros = (v) => v.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const count = (query) => query.then(({ count: n }) => n ?? 0);
const head = (table) => supabase.from(table).select("id", { count: "exact", head: true });

function monthStart(offset = 0) {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).toISOString();
}

/** File de validation de la formation, résumée par type. */
async function loadTrainingQueue() {
  const { data } = await supabase.rpc("admin_training_review_queue");
  const items = data ?? [];
  const by = (kind) => items.filter((i) => i.kind === kind).length;
  return {
    total: items.length,
    centers: by("center"),
    documents: by("center_document") + by("trainer_document"),
    specialties: by("trainer_category"),
  };
}

/** Tâches, chiffres clés et dernières inscriptions (super admin). */
async function loadPlatform(userId) {
  const since = monthStart();
  const [
    companiesToReview,
    profilesToReview,
    pendingCompanies,
    pendingKbis,
    pendingIds,
    pendingSocial,
    unreadSupport,
    candidates,
    newCandidates,
    companies,
    newCompanies,
    publishedJobs,
    newJobs,
    { data: companyTx },
    { data: centerTx },
    { data: lastProfiles },
    { data: lastCompanies },
    { data: lastCenters },
  ] = await Promise.all([
    // Comptes avec au moins un élément en attente (même règle que le filtre de la page Utilisateurs)
    count(head("companies").or(pendingOrFilter(PENDING_COMPANY_FIELDS))),
    countPendingProfiles(),
    count(head("companies").eq("company_status", "pending")),
    count(head("companies").eq("kbis_verification_status", "pending")),
    count(head("profiles").eq("id_verification_status", "pending")),
    count(head("profiles").eq("social_security_verification_status", "pending")),
    // Messages des utilisateurs (pas ceux envoyés par le support) encore non lus
    count(head("support_messages").eq("is_read", false).neq("sender_id", userId)),
    count(head("profiles").neq("profile_status", "deleted")),
    count(head("profiles").gte("created_at", since)),
    count(head("companies").neq("company_status", "deleted")),
    count(head("companies").gte("created_at", since)),
    count(head("jobs").eq("status", "published")),
    count(head("jobs").gte("created_at", since)),
    supabase.from("transactions").select("amount, transaction_type, event_type").gte("created_at", since),
    supabase.from("training_center_transactions").select("amount").gte("created_at", since),
    supabase
      .from("profiles")
      .select("id, firstname, lastname, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("companies").select("id, name, created_at").order("created_at", { ascending: false }).limit(5),
    supabase.from("training_centers").select("id, name, created_at").order("created_at", { ascending: false }).limit(5),
  ]);

  const revenueRows = [...(companyTx ?? []), ...(centerTx ?? []).map((t) => ({ ...t, _source: "center" }))].filter(
    (t) => revenueCategory(t) !== null,
  );

  const signups = [
    ...(lastProfiles ?? []).map((p) => ({
      id: `p:${p.id}`,
      name: [p.firstname, p.lastname].filter(Boolean).join(" ") || "Candidat",
      icon: UserRound,
      kind: "Candidat",
      href: `/dashboard/users?candidat=${p.id}`,
      created_at: p.created_at,
    })),
    ...(lastCompanies ?? []).map((c) => ({
      id: `c:${c.id}`,
      name: c.name || "Entreprise",
      icon: Building2,
      kind: "Entreprise",
      href: `/dashboard/users?entreprise=${c.id}`,
      created_at: c.created_at,
    })),
    ...(lastCenters ?? []).map((c) => ({
      id: `t:${c.id}`,
      name: c.name || "Centre de formation",
      icon: School,
      kind: "Centre de formation",
      href: `/dashboard/formation/centres?centre=${c.id}`,
      created_at: c.created_at,
    })),
  ]
    .filter((s) => s.created_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5);

  return {
    tasks: {
      companiesToReview,
      profilesToReview,
      pendingCompanies,
      pendingKbis,
      pendingIds,
      pendingSocial,
      unreadSupport,
    },
    stats: {
      candidates,
      newCandidates,
      companies,
      newCompanies,
      publishedJobs,
      newJobs,
      revenue: sumRevenue(revenueRows),
      payments: revenueRows.filter((t) => Number(t.amount) > 0).length,
    },
    signups,
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────

/** Accueil du back-office : ce qui attend une action, puis l'état de la plateforme. */
export function AdminHome({ user, role }) {
  const isSuper = role === "super_admin";
  const access = useAdminAccess();
  const [data, setData] = useState(null);
  const now = useNow();

  // Chaque bloc n'apparaît qu'avec le droit « Voir » sur sa rubrique (super admin : tout)
  const show = (module) => isSuper || can(access, module);
  const showTraining = show("centers") || show("trainers");
  const showPlatform = ["candidates", "companies", "jobs", "support", "finance"].some(show);

  useEffect(() => {
    if (access === undefined) return;
    let cancelled = false;
    Promise.all([
      showTraining ? loadTrainingQueue() : Promise.resolve(null),
      showPlatform ? loadPlatform(user.id) : Promise.resolve(null),
    ]).then(([training, platform]) => !cancelled && setData({ training, platform }));
    return () => {
      cancelled = true;
    };
  }, [access, showTraining, showPlatform, user.id]);

  if (!data) return <PageSkeleton />;

  const firstName = (user.user_metadata?.full_name || user.user_metadata?.name || "").split(" ")[0];
  const { training, platform } = data;

  const tasks = [
    ...(show("companies")
      ? [
          {
            href: pendingUsersHref("entreprises"),
            icon: Building2,
            title: "Entreprises en attente",
            count: platform.tasks.companiesToReview,
            detail:
              [
                platform.tasks.pendingCompanies &&
                  plural(platform.tasks.pendingCompanies, "compte à valider", "comptes à valider"),
                platform.tasks.pendingKbis &&
                  plural(platform.tasks.pendingKbis, "K-BIS à vérifier", "K-BIS à vérifier"),
              ]
                .filter(Boolean)
                .join(" · ") || null,
          },
        ]
      : []),
    ...(show("candidates")
      ? [
          {
            href: pendingUsersHref("candidats"),
            icon: IdCard,
            title: "Candidats en attente",
            count: platform.tasks.profilesToReview,
            detail:
              platform.tasks.pendingIds + platform.tasks.pendingSocial
                ? [
                    platform.tasks.pendingIds &&
                      plural(platform.tasks.pendingIds, "pièce d'identité", "pièces d'identité"),
                    platform.tasks.pendingSocial &&
                      plural(
                        platform.tasks.pendingSocial,
                        "attestation de sécurité sociale",
                        "attestations de sécurité sociale",
                      ),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : null,
          },
        ]
      : []),
    // Super admin : une ligne résumée ; admin limité : le détail de sa file
    ...(!showTraining
      ? []
      : isSuper
        ? [
            {
              href: "/dashboard/formation/validation",
              icon: ShieldCheck,
              title: "Formation",
              count: training.total,
              detail: training.total
                ? [
                    training.centers && plural(training.centers, "centre"),
                    training.documents && plural(training.documents, "document"),
                    training.specialties && plural(training.specialties, "spécialité"),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : null,
            },
          ]
        : [
            show("centers") && {
              href: "/dashboard/formation/validation",
              icon: School,
              title: "Centres à valider",
              count: training.centers,
            },
            {
              href: "/dashboard/formation/validation",
              icon: FileText,
              title: "Documents des centres et formateurs",
              count: training.documents,
            },
            show("trainers") && {
              href: "/dashboard/formation/validation",
              icon: GraduationCap,
              title: "Spécialités des formateurs",
              count: training.specialties,
            },
          ].filter(Boolean)),
    ...(show("support")
      ? [
          {
            href: "/dashboard/messages",
            icon: MessageSquare,
            title: "Messagerie support",
            count: platform.tasks.unreadSupport,
            detail: platform.tasks.unreadSupport
              ? plural(platform.tasks.unreadSupport, "message non lu", "messages non lus")
              : null,
          },
        ]
      : []),
  ];
  const todo = tasks.reduce((n, t) => n + t.count, 0);
  const SIGNUP_MODULE = { Candidat: "candidates", Entreprise: "companies", "Centre de formation": "centers" };
  const signups = (platform?.signups ?? []).filter((s) => show(SIGNUP_MODULE[s.kind]));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-10">
      <PageHeader
        title={`${greeting(now ?? new Date())}${firstName ? `, ${firstName}` : ""}`}
        meta={<Pill className="bg-primary/10 text-primary">{isSuper ? "Super admin" : "Admin"}</Pill>}
        description={
          <>
            <LiveDateTime now={now} />
            {" · "}
            {todo ? `${plural(todo, "élément attend", "éléments attendent")} votre validation.` : "Tout est à jour."}
          </>
        }
      />

      {platform && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 empty:hidden">
          {show("candidates") && (
            <Stat
              label="Candidats"
              value={platform.stats.candidates.toLocaleString("fr-FR")}
              detail={
                platform.stats.newCandidates
                  ? `+${platform.stats.newCandidates} ce mois-ci`
                  : "Aucun nouveau ce mois-ci"
              }
              href="/dashboard/users"
            />
          )}
          {show("companies") && (
            <Stat
              label="Entreprises"
              value={platform.stats.companies.toLocaleString("fr-FR")}
              detail={
                platform.stats.newCompanies
                  ? `+${platform.stats.newCompanies} ce mois-ci`
                  : "Aucune nouvelle ce mois-ci"
              }
              href="/dashboard/users"
            />
          )}
          {show("jobs") && (
            <Stat
              label="Offres en ligne"
              value={platform.stats.publishedJobs.toLocaleString("fr-FR")}
              detail={
                platform.stats.newJobs
                  ? `${plural(platform.stats.newJobs, "publiée", "publiées")} ce mois-ci`
                  : "Aucune ce mois-ci"
              }
              href="/dashboard/jobs"
            />
          )}
          {show("finance") && (
            <Stat
              label="Revenus du mois"
              value={euros(platform.stats.revenue)}
              detail={platform.stats.payments ? plural(platform.stats.payments, "paiement") : "Aucun paiement"}
              href="/dashboard/finance"
            />
          )}
        </div>
      )}

      {/* Pense-bête (propre à chaque admin) */}
      <TodoList />

      {/* Les raccourcis sont dans la barre latérale : ici, seulement ce qui demande une action */}
      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-8", signups.length > 0 && "lg:grid-cols-2")}>
        {tasks.length > 0 && (
          <section className="flex flex-col gap-3">
            <SectionTitle>À traiter</SectionTitle>
            <ListGroup>
              {tasks.map((t) => (
                <ListRow
                  key={t.title}
                  href={t.href}
                  icon={t.icon}
                  iconTone={
                    t.count ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-muted text-muted-foreground"
                  }
                  title={t.title}
                  subtitle={t.detail ?? (t.count ? "En attente de votre décision" : "Rien en attente")}
                  trailing={<TaskCount value={t.count} />}
                />
              ))}
            </ListGroup>
          </section>
        )}

        {signups.length > 0 && (
          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <Link href="/dashboard/users" className="text-primary text-sm hover:underline">
                  Tous les utilisateurs
                </Link>
              }
            >
              Dernières inscriptions
            </SectionTitle>
            <ListGroup>
              {signups.map((s) => (
                <ListRow
                  key={s.id}
                  href={s.href ?? "/dashboard/users"}
                  title={s.name}
                  subtitle={s.kind}
                  icon={s.icon}
                  iconTone="bg-muted text-foreground/70"
                  trailing={<RelativeDate iso={s.created_at} />}
                />
              ))}
            </ListGroup>
          </section>
        )}
      </div>
    </div>
  );
}

// ─── Briques ─────────────────────────────────────────────────────────────────

function TaskCount({ value }) {
  if (!value) {
    return (
      <span className="flex items-center gap-1 text-muted-foreground text-sm">
        <Check className="size-3.5" aria-hidden="true" />À jour
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex h-6 min-w-6 items-center justify-center rounded-full px-2 font-semibold text-xs tabular-nums",
        "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      )}
    >
      {value}
    </span>
  );
}

function RelativeDate({ iso }) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  const label =
    days <= 0
      ? "Aujourd'hui"
      : days === 1
        ? "Hier"
        : days < 7
          ? `Il y a ${days} jours`
          : new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return (
    <time dateTime={iso} className="shrink-0 text-muted-foreground text-sm">
      {label}
    </time>
  );
}
