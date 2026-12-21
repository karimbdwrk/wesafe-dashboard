"use client";

import Link from "next/link";

import {
  ArrowRight,
  Award,
  BadgeCheck,
  Building2,
  CalendarX2,
  Car,
  GraduationCap,
  Languages,
  MapPin,
  Sparkles,
  Zap,
} from "lucide-react";

import { ApplyButton, WishButton } from "@/components/jobs/job-candidate-actions";
import { ShareJobButton } from "@/components/jobs/share-job-button";
import { getCategoryLabel } from "@/constants/categories";
import { CERTIFICATIONS } from "@/constants/certifications";
import { DIPLOMAS } from "@/constants/diplomas";
import { DRIVING_LICENSES } from "@/constants/drivinglicences";
import { languages as LANGUAGES } from "@/constants/languages";
import { formatSalaryFr } from "@/constants/salary";
import { hasVerifiedBadge } from "@/lib/company-plans";
import { jobFiltersToQuery } from "@/lib/job-filters";
import { companyPath, isPublicCompany } from "@/lib/public-paths";
import { cn } from "@/lib/utils";

/*
 * Lecture d'une offre (jobs), miroir de wesafe-app/app/job.jsx :
 * mêmes libellés, mêmes sections (missions, profil, conditions).
 */

export const CONTRACT_LABEL = { cdi: "CDI", cdd: "CDD" };
const WORK_TIME_LABEL = { fulltime: "Temps plein", parttime: "Temps partiel" };
const SCHEDULE_LABEL = { daily: "Jour", nightly: "Nuit", mixed: "Mixte", variable: "Variable" };

/** Champs JSON (tableau) ou texte libre → tableau de chaînes. */
export function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      /* texte libre */
    }
    return value.trim() ? [value.trim()] : [];
  }
  return [];
}

export const isVerifiedCompany = (company) => hasVerifiedBadge(company?.subscription_status);

export const isSponsored = (job) =>
  Boolean(job.sponsorship_date) && job.sponsorship_date >= new Date().toISOString().slice(0, 10);

/** Salaire en notation française (12,50 €/h, 1 850 € – 2 100 €/mois), null si non précisé. */
export const jobSalary = formatSalaryFr;

export function jobPlace(job) {
  return [job.city, job.department !== job.city ? job.department : null].filter(Boolean).join(", ") || job.region || "";
}

/** Sigle enregistré sur l'offre (« SST ») → { code, name } d'après le référentiel ; inconnu → sigle seul. */
function describeAll(items, ref) {
  return items.map((code) => {
    const found = Object.values(ref).find((r) => r.acronym === code || r.name === code);
    return found ? { code: found.acronym, name: found.name } : { code, name: null };
  });
}

const languageName = (code) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

const shortDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export function relativeDate(dateStr) {
  if (!dateStr) return "";
  const days = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  if (days < 7) return `Il y a ${days} jours`;
  return new Date(dateStr).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/* ─── Logo ─── */

export function CompanyLogo({ company, size = "md" }) {
  const box = size === "lg" ? "size-16 rounded-[18px]" : "size-11 rounded-xl";
  if (company?.logo_url) {
    return (
      // biome-ignore lint/performance/noImgElement: logo du bucket public, dimensions variables
      <img
        src={company.logo_url}
        alt=""
        loading="lazy"
        className={cn(box, "shrink-0 border border-border/60 bg-white object-cover")}
      />
    );
  }
  return (
    <div className={cn(box, "flex shrink-0 items-center justify-center bg-muted")}>
      <Building2 className={size === "lg" ? "size-6 text-muted-foreground" : "size-5 text-muted-foreground"} />
    </div>
  );
}

export function VerifiedMark({ className }) {
  return (
    <BadgeCheck className={cn("size-4 shrink-0 text-primary", className)} aria-label="Entreprise vérifiée">
      <title>Entreprise vérifiée</title>
    </BadgeCheck>
  );
}

/* ─── Détail ─── */

/**
 * `expired` : offre lue par lien direct après expiration (bandeau, plus de candidature).
 * `titleAs` : « h2 » dans le panneau de la liste /jobs (la page a déjà son H1).
 */
export function JobDetail({ job, expired = false, titleAs: Title = "h1", className }) {
  const company = job.companies;
  const salary = jobSalary(job);

  const facts = [
    { label: "Contrat", value: CONTRACT_LABEL[job.contract_type] ?? job.contract_type },
    { label: "Temps", value: WORK_TIME_LABEL[job.work_time] ?? job.work_time },
    { label: "Salaire", value: salary ?? "Non précisé" },
    { label: "Horaires", value: SCHEDULE_LABEL[job.work_schedule] ?? job.work_schedule },
  ].filter((f) => f.value);

  const missions = parseList(job.missions);
  const profile = parseList(job.searched_profile);
  const spokenLanguages = parseList(job.languages).map(languageName);
  const requirements = [
    { title: "Diplômes", icon: GraduationCap, items: describeAll(parseList(job.diplomas_required), DIPLOMAS) },
    {
      title: "Certifications",
      icon: Award,
      items: describeAll(parseList(job.certifications_required), CERTIFICATIONS),
    },
    { title: "Permis", icon: Car, items: describeAll(parseList(job.driving_licenses), DRIVING_LICENSES) },
    // Langues : noms en toutes lettres, sur une ligne
    {
      title: "Langues",
      icon: Languages,
      items: spokenLanguages.length ? [{ code: spokenLanguages.join(" · "), name: null }] : [],
    },
  ].filter((g) => g.items.length > 0);

  const vacations = job.date_mode === "vacations" ? parseList(job.vacations) : [];
  const dates = job.start_date_asap
    ? "Dès que possible"
    : [job.start_date && shortDate(job.start_date), job.end_date && shortDate(job.end_date)]
        .filter(Boolean)
        .join(" → ");
  // Début de mission pour l'encart Last Minute : « dès que possible », 1re vacation ou date de début
  const firstDay = vacations[0]?.date ?? job.start_date;
  const lastMinuteStart = job.start_date_asap
    ? "dès que possible"
    : firstDay
      ? `le ${new Date(firstDay).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}`
      : null;
  const hours = [job.start_time?.slice(0, 5), job.end_time?.slice(0, 5)].filter(Boolean).join(" – ");
  const advantages = [
    job.packed_lunch && "Panier repas",
    job.accommodations && "Hébergement",
    ...parseList(job.reimbursements),
  ].filter(Boolean);

  const conditions = [
    vacations.length > 0
      ? {
          label: "Vacations",
          values: vacations.map(
            (v) => `${shortDate(v.date)}${v.start_time && v.end_time ? ` · ${v.start_time} – ${v.end_time}` : ""}`,
          ),
        }
      : dates
        ? { label: "Dates", values: [dates] }
        : null,
    hours ? { label: "Heures", values: [hours] } : null,
    advantages.length ? { label: "Avantages", values: advantages } : null,
  ].filter(Boolean);

  return (
    <article className={cn("flex flex-col", className)}>
      <header>
        <div className="flex items-center gap-4">
          <CompanyLogo company={company} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-medium text-[0.9375rem] text-muted-foreground">
              {/* Lien vers la fiche : entreprises validées seulement (les autres n'ont pas de page) */}
              {job.company_id && isPublicCompany(company) ? (
                <Link
                  href={companyPath({ id: job.company_id, name: company.name })}
                  className="truncate underline-offset-2 transition-colors hover:text-foreground hover:underline"
                >
                  {company?.name ?? "Entreprise"}
                </Link>
              ) : (
                <span className="truncate">{company?.name ?? "Entreprise"}</span>
              )}
              {isVerifiedCompany(company) && <VerifiedMark />}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[0.875rem] text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              {jobPlace(job) || "Lieu non précisé"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ShareJobButton job={job} />
            {!expired && <WishButton job={job} />}
          </div>
        </div>

        <Title className="mt-5 text-balance font-(family-name:--font-heading) font-bold text-[1.75rem] text-foreground leading-[1.15] tracking-[-0.02em] md:text-[2rem]">
          {job.title}
        </Title>

        {(isSponsored(job) || job.category) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {isSponsored(job) && (
              <Chip tone="primary">
                <Sparkles className="size-3" aria-hidden="true" /> Mise en avant
              </Chip>
            )}
            {job.category && <Chip>{getCategoryLabel(job.category)}</Chip>}
          </div>
        )}
      </header>

      {expired ? (
        <ExpiredNotice href={similarJobsHref(job)} />
      ) : (
        job.isLastMinute && <LastMinuteNotice start={lastMinuteStart} />
      )}

      {facts.length > 0 && (
        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-border/70 bg-border/70 sm:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="bg-card px-4 py-3.5">
              <dt className="text-[0.75rem] text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-8 space-y-9">
        <Section title="Description">
          {job.description?.trim() ? (
            <p className="whitespace-pre-line text-[0.9375rem] text-foreground/90 leading-relaxed">
              {job.description.trim()}
            </p>
          ) : (
            <p className="text-[0.9375rem] text-muted-foreground">Aucune description.</p>
          )}
        </Section>

        {missions.length > 0 && (
          <Section title="Missions">
            <BulletList items={missions} />
          </Section>
        )}

        {(profile.length > 0 || requirements.length > 0) && (
          <Section title="Profil recherché">
            {profile.length > 0 && <BulletList items={profile} />}
            {requirements.length > 0 && (
              <dl
                className={cn(
                  "grid gap-px overflow-hidden rounded-[20px] border border-border/70 bg-border/70 sm:grid-cols-2",
                  profile.length > 0 && "mt-5",
                )}
              >
                {requirements.map(({ title, icon: Icon, items }) => (
                  // Rubrique seule sur sa ligne (nombre impair) : pleine largeur
                  <div key={title} className="bg-card px-4 py-3.5 sm:last:odd:col-span-2">
                    <dt className="flex items-center gap-1.5 text-[0.75rem] text-muted-foreground">
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                      {title}
                    </dt>
                    {items.map((item) => (
                      <dd key={item.code} className="mt-2 first-of-type:mt-1.5">
                        <p className="font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{item.code}</p>
                        {item.name && (
                          <p className="text-[0.8125rem] text-muted-foreground leading-snug">{item.name}</p>
                        )}
                      </dd>
                    ))}
                  </div>
                ))}
              </dl>
            )}
          </Section>
        )}

        {conditions.length > 0 && (
          <Section title="Conditions">
            <dl className="divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/70 bg-card">
              {conditions.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-6 px-4 py-3.5">
                  <dt className="text-[0.9375rem] text-muted-foreground">{row.label}</dt>
                  <dd className="text-right font-medium text-[0.9375rem] text-foreground">
                    {row.values.map((v) => (
                      <p key={v}>{v}</p>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
      </div>

      {/* Action : barre translucide accrochée en bas de la zone de lecture, le texte défile dessous */}
      <div className="material-chrome sticky bottom-0 z-10 mt-10 -mx-6 flex items-center justify-between gap-4 border-border/60 border-t px-6 py-3 lg:-mx-10 lg:px-10">
        <p className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
          {job.isLastMinute && (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
              <Zap className="size-3.5" aria-hidden="true" />
              Last Minute ·
            </span>
          )}
          Publiée {relativeDate(job.created_at).toLowerCase()}
        </p>
        {expired ? (
          <Link
            href={similarJobsHref(job)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-5 font-semibold text-[0.9375rem] text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-70"
          >
            Offres similaires
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <ApplyButton job={job} />
        )}
      </div>
    </article>
  );
}

/* ─── Briques ─── */

/** Liste /jobs filtrée sur le métier de l'offre (ou toutes les offres). */
function similarJobsHref(job) {
  const query = jobFiltersToQuery({ category: job.category ?? "" });
  return query ? `/jobs?${query}` : "/jobs";
}

/** Offre expirée, ouverte par lien direct : plus de candidature, renvoi vers les offres du même métier. */
function ExpiredNotice({ href }) {
  return (
    <div className="mt-5 flex items-center gap-3.5 rounded-[20px] bg-muted px-4 py-3.5 ring-1 ring-border/70 ring-inset">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground/80 text-background">
        <CalendarX2 className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">
          Cette offre n&apos;est plus disponible
        </p>
        <p className="text-[0.8125rem] text-muted-foreground leading-snug">
          Elle a expiré ou a été pourvue.{" "}
          <Link href={href} className="font-medium text-primary underline-offset-2 hover:underline">
            Voir les offres similaires
          </Link>
        </p>
      </div>
    </div>
  );
}

/** Encart d'une mission Last Minute (urgente, début sous 7 jours) : ambre, comme dans la liste des offres. */
function LastMinuteNotice({ start }) {
  return (
    <div className="mt-5 flex items-center gap-3.5 rounded-[20px] bg-amber-500/10 px-4 py-3.5 ring-1 ring-amber-500/25 ring-inset">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-[0_6px_16px_-6px_rgb(245_158_11/0.7)]">
        <Zap className="size-5" fill="currentColor" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-[0.9375rem] text-amber-950 tracking-[-0.01em] dark:text-amber-100">
          Mission Last Minute
        </p>
        <p className="text-[0.8125rem] text-amber-900/75 leading-snug dark:text-amber-200/75">
          Mission urgente, à pourvoir rapidement{start ? ` : début ${start}` : ""}.
        </p>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <h2 className="mb-3 font-semibold text-[1.0625rem] text-foreground tracking-[-0.01em]">{title}</h2>
      {children}
    </section>
  );
}

function BulletList({ items }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[0.9375rem] text-foreground/90 leading-relaxed">
          <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

export function Chip({ children, tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-[0.75rem]",
        tone === "primary" ? "bg-primary/10 text-primary" : "bg-muted text-foreground/80",
      )}
    >
      {children}
    </span>
  );
}
