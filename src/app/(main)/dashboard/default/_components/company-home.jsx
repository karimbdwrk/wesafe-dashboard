"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  ArrowRight,
  Briefcase,
  Building2,
  CircleCheck,
  ClipboardList,
  Clock,
  MessageSquare,
  PenLine,
  Plus,
  Users,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { COMPANY_PLAN_KEYS, COMPANY_PLANS } from "@/lib/billing/plans";
import { COMPANY_APPLICATION_STATUS, isMissionDone } from "@/lib/company-application-status";
import { canMessageCandidates } from "@/lib/company-plans";
import { greeting } from "@/lib/greeting";
import { EMPTY_JOB_QUOTA, fetchJobQuota } from "@/lib/job-quota";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { LiveDateTime, useNow } from "../../_components/live-clock";
import { Meter, PageSkeleton, SectionTitle, Stat, StatusPill } from "../../_components/space-ui";
import { TodoList } from "../../_components/todo-list";

/*
 * Accueil de l'entreprise, sur le modèle de l'accueil candidat : ce qui attend
 * une action (contrats à signer, candidatures à examiner, messages), chiffres
 * clés, dernières candidatures, offres en ligne, abonnement, puis le pense-bête.
 */

const PLAN_LABEL = Object.fromEntries(COMPANY_PLAN_KEYS.map((k) => [k, COMPANY_PLANS[k].label]));
const DAY = 24 * 60 * 60 * 1000;

const TONE = {
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  primary: "bg-primary/10 text-primary",
  info: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
};

const nameOf = (p) => [p?.firstname, p?.lastname].filter(Boolean).join(" ") || "Candidat";
const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

function relativeDay(iso) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  if (days < 7) return `Il y a ${days} jours`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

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

const linkClass = "font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60";

export function CompanyHome() {
  const router = useRouter();
  const now = useNow();
  const [state, setState] = useState(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: company }, { data: applications }, { data: jobs }, { count: unread }] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name, logo_url, company_status, subscription_status")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("applications")
          .select(
            "id, current_status, created_at, updated_at, company_notification, job_id, profiles(firstname, lastname, avatar_url), jobs(id, title)",
          )
          .eq("company_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("jobs")
          .select("id, title, city, status, created_at, isLastMinute")
          .eq("company_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("messages")
          .select("id", { count: "exact", head: true })
          .neq("sender_id", user.id)
          .eq("is_read", false),
      ]);
      const quota = await fetchJobQuota().catch((e) => {
        console.error("[entreprise] quota :", e);
        return EMPTY_JOB_QUOTA;
      });
      setState({ company, applications: applications ?? [], jobs: jobs ?? [], unread: unread ?? 0, quota });
    })().catch((e) => {
      console.error("[entreprise] accueil :", e);
      toast.error("Impossible de charger votre accueil.");
      setState({ company: null, applications: [], jobs: [], unread: 0, quota: EMPTY_JOB_QUOTA });
    });
  }, []);

  if (!state) return <PageSkeleton />;
  const { company, applications, jobs, unread, quota } = state;
  const active = company?.company_status === "active";
  const plan = company?.subscription_status ?? "standard";

  // Quota d'offres sur 30 jours glissants, calculé en base (même règle que « Mes offres »)
  const limit = quota.limit;
  const recentJobs = quota.used;
  const quotaReached = quota.reached;

  const published = jobs.filter((j) => j.status === "published");
  const toReview = applications.filter((a) => (a.current_status ?? "applied") === "applied");
  const toSign = applications.filter((a) => a.current_status === "contract_signed_candidate");
  const missions = applications.filter((a) => isMissionDone(a.current_status));
  const recent = applications.slice(0, 5);
  const applicantsByJob = applications.reduce((m, a) => m.set(a.job_id, (m.get(a.job_id) ?? 0) + 1), new Map());

  function handleNewOffer() {
    if (!active) {
      toast.error("Compte en attente de validation", {
        description:
          "Votre compte est en cours de vérification par notre équipe. Vous pourrez publier des offres dès son activation.",
      });
      return;
    }
    if (quotaReached) {
      toast.error("Quota d'offres atteint", {
        description: `Vous avez publié ${limit} offre${limit > 1 ? "s" : ""} sur les 30 derniers jours. Passez à un abonnement supérieur pour en publier davantage.`,
      });
      return;
    }
    router.push("/dashboard/my-jobs?new=true");
  }

  const appLink = (a) => `/dashboard/my-applications?id=${a.id}`;
  const tasks = [];
  if (!active)
    tasks.push(
      <TaskRow
        key="pending"
        href="/dashboard/company/documents"
        icon={Clock}
        tone="warning"
        title="Compte en attente de validation"
        text="Notre équipe vérifie votre K-BIS. Vous pourrez publier dès l'activation."
      />,
    );
  if (toSign.length)
    tasks.push(
      <TaskRow
        key="sign"
        href={appLink(toSign[0])}
        icon={PenLine}
        tone="warning"
        title={toSign.length > 1 ? `${toSign.length} contrats à signer` : "Un contrat à signer"}
        text={
          toSign.length > 1
            ? "Les candidats ont signé : à vous de finaliser."
            : `${nameOf(toSign[0].profiles)} a signé · ${toSign[0].jobs?.title ?? ""}`
        }
      />,
    );
  if (toReview.length)
    tasks.push(
      <TaskRow
        key="review"
        href={toReview.length === 1 ? appLink(toReview[0]) : "/dashboard/my-applications"}
        icon={ClipboardList}
        tone="info"
        title={toReview.length > 1 ? `${toReview.length} candidatures à examiner` : "Une candidature à examiner"}
        text={
          toReview.length > 1
            ? "Sélectionnez les profils qui vous intéressent, ou refusez les autres."
            : `${nameOf(toReview[0].profiles)} · ${toReview[0].jobs?.title ?? ""}`
        }
      />,
    );
  if (unread > 0 && canMessageCandidates(plan))
    tasks.push(
      <TaskRow
        key="messages"
        href="/dashboard/messagerie"
        icon={MessageSquare}
        title={unread > 1 ? `${unread} messages non lus` : "Un message non lu"}
        text="Des candidats vous ont écrit."
      />,
    );
  if (active && published.length === 0)
    tasks.push(
      <TaskRow
        key="publish"
        href="/dashboard/my-jobs?new=true"
        icon={Briefcase}
        title="Aucune offre en ligne"
        text="Publiez une offre pour recevoir des candidatures."
      />,
    );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/dashboard/company"
            aria-label="Mon entreprise"
            className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-white font-semibold text-lg text-primary outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
          >
            {company?.logo_url ? (
              // biome-ignore lint/performance/noImgElement: logo du bucket public, taille fixe
              <img src={company.logo_url} alt="" className="size-full object-contain" />
            ) : company?.name ? (
              initials(company.name)
            ) : (
              <Building2 className="size-6 text-muted-foreground" aria-hidden="true" />
            )}
          </Link>
          <div className="min-w-0">
            <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">
              {greeting(now ?? new Date())}
              {company?.name ? `, ${company.name}` : ""}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-sm">
              <LiveDateTime now={now} />
              <span aria-hidden="true">·</span>
              <span>Formule {PLAN_LABEL[plan] ?? "Standard"}</span>
            </p>
          </div>
        </div>
        <Button
          onClick={handleNewOffer}
          className={cn("shrink-0 rounded-full", (!active || quotaReached) && "opacity-60")}
        >
          <Plus className="mr-1.5 size-4" aria-hidden="true" />
          Nouvelle offre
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
              <p className="text-muted-foreground text-sm">Aucune candidature, aucun contrat ni message en attente.</p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Offres en ligne" value={published.length} href="/dashboard/my-jobs" />
        <Stat
          label="À examiner"
          value={toReview.length}
          tone={toReview.length ? "warning" : undefined}
          href="/dashboard/my-applications"
        />
        <Stat label="Missions conclues" value={missions.length} href="/dashboard/my-applications" />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="flex min-w-0 flex-col gap-3">
          <SectionTitle
            action={
              applications.length > 0 && (
                <Link href="/dashboard/my-applications" className={linkClass}>
                  Tout voir
                </Link>
              )
            }
          >
            Dernières candidatures
          </SectionTitle>
          {recent.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Users className="size-6" aria-hidden="true" />
              </span>
              <span className="mt-1 font-semibold">Aucune candidature pour l'instant</span>
              <span className="max-w-sm text-muted-foreground text-sm">
                Les candidats qui postulent à vos offres apparaîtront ici, sur le site comme dans l'app.
              </span>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>li+li]:border-border/60 [&>li+li]:border-t">
              {recent.map((a) => {
                const name = nameOf(a.profiles);
                return (
                  <li key={a.id}>
                    <Link
                      href={appLink(a)}
                      className="flex items-center gap-3.5 px-4 py-3 outline-none transition-colors duration-200 hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
                    >
                      <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary text-sm">
                        {a.profiles?.avatar_url ? (
                          // biome-ignore lint/performance/noImgElement: avatar hébergé sur Supabase Storage
                          <img src={a.profiles.avatar_url} alt="" className="size-full object-cover" />
                        ) : (
                          initials(name)
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span
                            className={cn(
                              "truncate text-[0.9375rem]",
                              a.company_notification ? "font-semibold" : "font-medium",
                            )}
                          >
                            {name}
                          </span>
                          {a.company_notification && (
                            <span className="size-2 shrink-0 rounded-full bg-primary">
                              <span className="sr-only">Nouveau</span>
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-muted-foreground text-sm">
                          {a.jobs?.title ?? "Offre supprimée"} · {relativeDay(a.created_at)}
                        </span>
                      </span>
                      <StatusPill
                        map={COMPANY_APPLICATION_STATUS}
                        status={a.current_status ?? "applied"}
                        className="hidden sm:inline-flex"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <Link href="/dashboard/my-jobs" className={linkClass}>
                  Mes offres
                </Link>
              }
            >
              Offres en ligne
            </SectionTitle>
            {published.length === 0 ? (
              <button
                type="button"
                onClick={handleNewOffer}
                className="flex items-center gap-3 rounded-2xl border-2 border-border/70 border-dashed p-4 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-muted"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Plus className="size-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium text-[0.9375rem]">Publier une offre</span>
                  <span className="block text-muted-foreground text-sm">En quelques minutes, depuis le site.</span>
                </span>
              </button>
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>li+li]:border-border/60 [&>li+li]:border-t">
                {published.slice(0, 4).map((j) => {
                  const n = applicantsByJob.get(j.id) ?? 0;
                  return (
                    <li key={j.id}>
                      <Link
                        href={`/dashboard/my-jobs?job=${j.id}`}
                        className="flex items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            {j.isLastMinute && (
                              <Zap className="size-3.5 shrink-0 text-amber-500" aria-label="Last Minute" />
                            )}
                            <span className="truncate font-medium text-sm">{j.title}</span>
                          </span>
                          <span className="block truncate text-muted-foreground text-xs">
                            {[
                              j.city,
                              `publiée le ${new Date(j.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-semibold text-sm tabular-nums">{n}</span>
                          <span className="block text-muted-foreground text-xs">candidat{n > 1 ? "s" : ""}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-muted-foreground text-sm">Votre formule</p>
                <p className="font-semibold text-lg tracking-[-0.01em]">{PLAN_LABEL[plan] ?? "Standard"}</p>
              </div>
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href="/dashboard/billing">{plan === "premium" ? "Gérer" : "Changer"}</Link>
              </Button>
            </div>
            {limit === Infinity ? (
              <p className="text-muted-foreground text-sm">
                Offres illimitées · {recentJobs} publiée{recentJobs > 1 ? "s" : ""} sur 30 jours.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted-foreground">Offres sur 30 jours</span>
                  <span className="font-medium tabular-nums">
                    {recentJobs} / {limit}
                  </span>
                </div>
                <Meter value={recentJobs} max={limit} label="Offres publiées sur 30 jours" />
                {quotaReached && (
                  <p className="text-amber-700 text-xs dark:text-amber-300">
                    Quota atteint : une place se libère 30 jours après chaque publication.
                  </p>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>

      <TodoList />
    </div>
  );
}
