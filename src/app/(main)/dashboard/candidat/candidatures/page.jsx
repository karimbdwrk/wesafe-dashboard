"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ChevronRight, ClipboardList, FileSignature, PenLine, Sparkles, Zap } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { formatRelativeDate } from "@/components/job-card";
import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  applicationNeedsAction,
  CONTRACT_SIGN_STATUS,
  contractSignStatus,
  currentCandidateId,
  fetchMyApplications,
  isApplicationOpen,
} from "@/lib/candidate/candidate";
import { formatDate } from "@/lib/training/training";

import { PageHeader, PageSkeleton, SearchField, Segmented, StatusPill } from "../../_components/space-ui";
import { CompanyLogo, StepTrack, stepInfo } from "./_components/application-ui";

/*
 * Candidatures du candidat : une carte par candidature (recruteur, poste,
 * statut, progression dans le parcours). Un contrat à signer passe en tête,
 * en carte d'action ; les contrats sont regroupés dans la colonne de droite.
 */

const FILTERS = [
  { key: "open", label: "En cours" },
  { key: "done", label: "Terminées" },
  { key: "all", label: "Toutes" },
];

const HOW_IT_WORKS = [
  "Le recruteur étudie votre profil et vos documents.",
  "S'il vous retient, il peut vous écrire dans la messagerie.",
  "Il confirme la mission, ou vous envoie d'abord un contrat.",
  "Vous signez le contrat avec un code reçu par email.",
];

// Ressort amorti critique : aucun rebond, interruptible
const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };

/** « Il y a 3 jours » → « il y a 3 jours » dans une phrase. */
const relative = (date) => {
  const rel = formatRelativeDate(date);
  if (!rel) return null;
  return /^\d/.test(rel) ? `le ${rel}` : rel.charAt(0).toLowerCase() + rel.slice(1);
};

const normalize = (s) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function ApplicationCard({ a }) {
  const status = a.current_status ?? "applied";
  const hasContract = (a.contracts ?? []).length > 0;
  const { label, position, total } = stepInfo(status, hasContract);
  const rejected = status === "rejected";
  const updated = relative(a.updated_at ?? a.created_at);
  const meta = [a.jobs?.city, a.jobs?.contract_type, `Postulé le ${formatDate(a.created_at)}`].filter(Boolean);
  return (
    <Link
      href={`/dashboard/candidat/candidatures/${a.id}`}
      className="group flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-xs outline-none transition-[transform,box-shadow,border-color] duration-150 hover:border-border hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] sm:p-5"
    >
      <div className="flex items-start gap-3">
        <CompanyLogo company={a.companies} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-muted-foreground text-sm">{a.companies?.name ?? "Recruteur"}</p>
          <h3 className="line-clamp-2 font-semibold text-[1.0625rem] leading-snug tracking-[-0.01em]">
            {a.jobs?.title ?? "Offre supprimée"}
          </h3>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground text-xs">
            {a.jobs?.isLastMinute && (
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                <Zap className="size-3" aria-hidden="true" />
                Last Minute ·
              </span>
            )}
            {meta.join(" · ")}
          </p>
        </div>
        <StatusPill map={APPLICATION_STATUS} status={status} className="hidden sm:inline-flex" />
        <ChevronRight
          className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>

      <div className="flex flex-col gap-2">
        <StepTrack status={status} hasContract={hasContract} />
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className={rejected ? "font-medium text-red-600 dark:text-red-400" : "font-medium"}>
            {rejected ? "Non retenue" : `Étape ${position} sur ${total} · ${label}`}
          </span>
          {updated && <span className="shrink-0 text-muted-foreground">Mis à jour {updated}</span>}
        </div>
      </div>
    </Link>
  );
}

/** Carte d'action : le contrat à signer passe avant tout le reste. */
function SignCard({ contract, count }) {
  const a = contract.application;
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-amber-500/10 p-5 ring-1 ring-amber-500/25 ring-inset sm:flex-row sm:items-center">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
        <PenLine className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold tracking-[-0.01em]">
          {count > 1 ? `${count} contrats vous attendent` : "Un contrat vous attend"}
        </h2>
        <p className="mt-0.5 text-muted-foreground text-sm">
          {[a.jobs?.title, a.companies?.name].filter(Boolean).join(" · ")}. Relisez-le, puis signez avec le code à 6
          chiffres reçu par email.
        </p>
      </div>
      <Button asChild className="shrink-0 rounded-full">
        <Link href={`/contracts/${contract.id}`}>Relire et signer</Link>
      </Button>
    </section>
  );
}

function ContractsCard({ contracts }) {
  return (
    <section className="rounded-2xl border border-border/60 bg-card shadow-xs" aria-labelledby="contracts-title">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 id="contracts-title" className="font-semibold tracking-[-0.01em]">
          Mes contrats
        </h2>
        {contracts.length > 0 && <span className="text-muted-foreground text-sm tabular-nums">{contracts.length}</span>}
      </div>
      {contracts.length === 0 ? (
        <p className="px-4 pb-4 text-muted-foreground text-sm">
          Quand un recruteur vous enverra un contrat, il apparaîtra ici pour être relu et signé.
        </p>
      ) : (
        <ul className="flex flex-col p-1.5 pt-0">
          {contracts.map((c) => (
            <li key={c.id}>
              <Link
                href={`/contracts/${c.id}`}
                className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                  <FileSignature className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-sm">
                    {c.application.jobs?.title ?? "Contrat de travail"}
                  </span>
                  <span className="block truncate text-muted-foreground text-xs">
                    {[c.application.companies?.name, c.generated_at && formatDate(c.generated_at)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <StatusPill map={CONTRACT_SIGN_STATUS} status={contractSignStatus(c)} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function CandidateApplicationsPage() {
  const [applications, setApplications] = useState(null);
  const [filter, setFilter] = useState("open");
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      try {
        setApplications(await fetchMyApplications(await currentCandidateId()));
      } catch (e) {
        console.error("[candidat] candidatures :", e);
        setApplications([]);
      }
    })();
  }, []);

  if (!applications) return <PageSkeleton />;

  if (applications.length === 0)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Mes candidatures" />
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 border-dashed px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ClipboardList className="size-6" aria-hidden="true" />
          </span>
          <div className="flex max-w-sm flex-col gap-1">
            <h2 className="font-semibold text-lg tracking-[-0.01em]">Aucune candidature pour l'instant</h2>
            <p className="text-muted-foreground text-sm">
              Postulez à une offre sur le site ou dans l'app WeSafe : vous suivrez ici chaque étape, jusqu'au contrat.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild className="rounded-full">
              <Link href="/dashboard/candidat/offres">
                <Sparkles className="mr-1.5 size-4" aria-hidden="true" />
                Offres pour vous
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/jobs">Toutes les offres</Link>
            </Button>
          </div>
        </div>
      </div>
    );

  const open = applications.filter((a) => isApplicationOpen(a.current_status));
  const done = applications.filter((a) => !isApplicationOpen(a.current_status));
  const q = normalize(query.trim());
  const list = (filter === "open" ? open : filter === "done" ? done : applications).filter(
    (a) => !q || normalize(`${a.jobs?.title} ${a.companies?.name} ${a.jobs?.city}`).includes(q),
  );
  const contracts = applications
    .flatMap((a) => (a.contracts ?? []).map((c) => ({ ...c, application: a })))
    .sort((x, y) => new Date(y.generated_at ?? 0) - new Date(x.generated_at ?? 0));
  // Contrats à signer : candidature au statut « Contrat à signer », contrat pas encore signé
  const toSign = contracts.filter((c) => applicationNeedsAction(c.application.current_status) && !c.isSigned);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Mes candidatures"
          description={
            open.length > 0
              ? `${open.length} en cours. Le statut change dès que le recruteur avance.`
              : "Le statut change dès que le recruteur avance."
          }
          actions={
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/dashboard/candidat/offres">
                <Sparkles className="mr-1.5 size-4" aria-hidden="true" />
                Offres pour vous
              </Link>
            </Button>
          }
        />

        {toSign[0] && <SignCard contract={toSign[0]} count={toSign.length} />}

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Segmented
                label="Filtrer les candidatures"
                value={filter}
                onChange={setFilter}
                options={FILTERS.map((f) => ({
                  ...f,
                  count: f.key === "open" ? open.length : f.key === "done" ? done.length : applications.length,
                }))}
              />
              {applications.length > 5 && (
                <SearchField
                  value={query}
                  onChange={setQuery}
                  placeholder="Poste, entreprise, ville"
                  className="sm:w-64"
                />
              )}
            </div>

            {list.length === 0 ? (
              <div className="flex flex-col items-center gap-1 rounded-2xl border border-border/70 border-dashed px-6 py-12 text-center">
                <p className="font-medium">
                  {q
                    ? "Aucune candidature ne correspond"
                    : filter === "open"
                      ? "Aucune candidature en cours"
                      : "Aucune candidature terminée"}
                </p>
                <p className="text-muted-foreground text-sm">
                  {q
                    ? "Essayez un autre mot."
                    : filter === "open"
                      ? "Vos prochaines candidatures apparaîtront ici."
                      : "Les candidatures finalisées ou non retenues apparaîtront ici."}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                <AnimatePresence initial={false} mode="popLayout">
                  {list.map((a) => (
                    <motion.li
                      key={a.id}
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={SPRING}
                    >
                      <ApplicationCard a={a} />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>

          <aside className="flex flex-col gap-4">
            <ContractsCard contracts={contracts} />
            <section className="rounded-2xl bg-muted/50 p-4" aria-labelledby="how-title">
              <h2 id="how-title" className="font-semibold text-sm">
                Comment ça se passe
              </h2>
              <ol className="mt-3 flex flex-col gap-2.5 text-muted-foreground text-sm">
                {HOW_IT_WORKS.map((t, i) => (
                  <li key={t} className="flex gap-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-background font-medium text-foreground text-xs tabular-nums">
                      {i + 1}
                    </span>
                    {t}
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </MotionConfig>
  );
}
