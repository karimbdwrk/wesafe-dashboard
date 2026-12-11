"use client";

import { CATEGORY } from "@/constants/categories";

import { DetailSection, Pill } from "./space-ui";

/*
 * Offres d'emploi (table `jobs`) : libellés, aides d'affichage et sections du
 * détail d'une offre. Partagé entre l'espace entreprise (« Mes offres ») et
 * le back-office (« Offres d'emploi »).
 */

export const CONTRACT_LABEL = { cdi: "CDI", cdd: "CDD" };
export const STATUS_CONFIG = {
  published: { label: "Publiée", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  draft: { label: "Brouillon", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  archived: { label: "Archivée", className: "bg-muted text-muted-foreground" },
};
export const LM_PILL = "bg-amber-500/10 text-amber-700 dark:text-amber-300";
export const SPONSOR_PILL = "bg-primary/10 text-primary";

export function isSponsorshipActive(job) {
  if (!job.sponsorship_date) return false;
  const today = new Date().toISOString().split("T")[0];
  return job.sponsorship_date >= today;
}

export function getCatLabel(id) {
  const cat = CATEGORY.find((c) => c.id === id);
  return cat ? `${cat.acronym} — ${cat.name}` : id;
}

export function getCatAcronym(id) {
  return CATEGORY.find((c) => c.id === id)?.acronym ?? id;
}

export function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const WORK_SCHEDULE_LABEL = {
  variable: "Horaires variables",
  daily: "Journée",
  nightly: "Nuit",
  mixed: "Mixte",
};
const WORK_TIME_LABEL = { fulltime: "Temps plein", parttime: "Temps partiel" };

export function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getSalaryDisplay(job) {
  if (job.salary_type === "selon_profil") return "Selon profil";
  if (job.salary_hourly) return `${Number(job.salary_hourly).toFixed(2)} €/h`;
  if (job.salary_monthly_fixed) return `${job.salary_monthly_fixed} €/mois`;
  if (job.salary_annual_fixed) return `${job.salary_annual_fixed} €/an`;
  if (job.salary_monthly_min && job.salary_monthly_max)
    return `${job.salary_monthly_min} – ${job.salary_monthly_max} €/mois`;
  if (job.salary_annual_min && job.salary_annual_max) return `${job.salary_annual_min} – ${job.salary_annual_max} €/an`;
  if (job.salary_min && job.salary_max) return `${job.salary_min} – ${job.salary_max} €`;
  if (job.salary_amount) return `${job.salary_amount} €`;
  return null;
}

function InfoGrid({ items }) {
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3">
      {visible.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="mt-0.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TagList({ items }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-xs">
          {item}
        </span>
      ))}
    </div>
  );
}

function BulletList({ items }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item, id) => (
        <li key={item.uuid ?? id} className="flex gap-2.5 text-sm leading-relaxed">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pastilles Last Minute / sponsoring d'une offre. */
export function JobBadges({ job }) {
  return (
    <>
      {job.isLastMinute && <Pill className={LM_PILL}>Last Minute</Pill>}
      {isSponsorshipActive(job) && (
        <Pill className={SPONSOR_PILL}>Sponsorisée jusqu&apos;au {formatDate(job.sponsorship_date)}</Pill>
      )}
    </>
  );
}

/** Sections du détail d'une offre (contrat, description, missions, profil, qualifications, avantages). */
export function JobDetailSections({ job }) {
  const salary = getSalaryDisplay(job);
  const missions = parseList(job.missions);
  const searchedProfile = parseList(job.searched_profile);
  const diplomas = parseList(job.diplomas_required);
  const certifications = parseList(job.certifications_required);
  const drivingLicenses = parseList(job.driving_licenses);
  const languages = parseList(job.languages);

  const avantages = [
    job.packed_lunch && "Panier repas",
    job.accommodations && "Hébergement",
    job.reimbursements && "Remboursements",
    job.vacations && "Congés payés",
    job.sponsorship_date && "Parrainage",
  ].filter(Boolean);

  const qualifications = [
    ["Diplômes", diplomas],
    ["Certifications", certifications],
    ["Permis de conduire", drivingLicenses],
    ["Langues", languages],
  ].filter(([, list]) => list.length);

  return (
    <>
      <DetailSection title="Contrat et planning">
        <InfoGrid
          items={[
            job.work_time && ["Temps de travail", WORK_TIME_LABEL[job.work_time] ?? job.work_time],
            job.work_schedule && ["Planning", WORK_SCHEDULE_LABEL[job.work_schedule] ?? job.work_schedule],
            job.weekly_hours && ["Heures / semaine", `${job.weekly_hours} h`],
            job.daily_hours && ["Heures / jour", `${job.daily_hours} h`],
            job.start_time && ["Heure de début", job.start_time],
            job.end_time && ["Heure de fin", job.end_time],
            job.start_date && ["Début", formatDate(job.start_date)],
            job.end_date && ["Fin", formatDate(job.end_date)],
            salary && ["Rémunération", salary],
            job.cnaps_required && ["Carte CNAPS", "Requise"],
          ]}
        />
      </DetailSection>

      {job.description && (
        <DetailSection title="Description du poste">
          <p className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed">{job.description}</p>
        </DetailSection>
      )}

      {missions.length > 0 && (
        <DetailSection title="Missions">
          <BulletList items={missions} />
        </DetailSection>
      )}

      {searchedProfile.length > 0 && (
        <DetailSection title="Profil recherché">
          <BulletList items={searchedProfile} />
        </DetailSection>
      )}

      {qualifications.length > 0 && (
        <DetailSection title="Qualifications requises">
          <dl className="flex flex-col gap-3">
            {qualifications.map(([label, list]) => (
              <div key={label} className="flex flex-col gap-1.5">
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd>
                  <TagList items={list} />
                </dd>
              </div>
            ))}
          </dl>
        </DetailSection>
      )}

      {avantages.length > 0 && (
        <DetailSection title="Avantages">
          <TagList items={avantages} />
        </DetailSection>
      )}

      <p className="border-border/60 border-t px-6 py-4 text-muted-foreground text-xs">
        Créée le {formatDate(job.created_at)}
        {job.updated_at && job.updated_at !== job.created_at && ` · modifiée le ${formatDate(job.updated_at)}`}
      </p>
    </>
  );
}
