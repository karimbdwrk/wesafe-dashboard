"use client";

import { Building2, Check, X } from "lucide-react";

import { APPLICATION_STATUS, applicationPath } from "@/lib/candidate/candidate";
import { formatDate } from "@/lib/training/training";
import { cn } from "@/lib/utils";

/*
 * Briques communes aux pages candidatures : logo du recruteur, barre de
 * progression et frise des étapes. Le parcours (3 ou 5 étapes) dépend de la
 * présence d'un contrat, comme dans l'app.
 */

/** Libellés courts des étapes, pour la frise. */
const STEP_LABEL = {
  applied: "Candidature envoyée",
  selected: "Profil sélectionné",
  contract_sent: "Contrat reçu",
  contract_signed_candidate: "Contrat signé",
  contract_signed_pro: "Contrat finalisé",
  confirmed: "Mission confirmée",
};

/** Étape en cours : libellé, rang (1…n) et nombre d'étapes du parcours. */
export function stepInfo(status, hasContract) {
  const steps = applicationPath(status, hasContract);
  const index = Math.max(0, steps.indexOf(status));
  return { steps, index, position: index + 1, total: steps.length, label: STEP_LABEL[steps[index]] };
}

export function CompanyLogo({ company, className }) {
  return (
    <span
      className={cn(
        "flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-white",
        className,
      )}
    >
      {company?.logo_url ? (
        // biome-ignore lint/performance/noImgElement: logo du bucket public, taille fixe
        <img src={company.logo_url} alt="" className="size-full object-contain" />
      ) : (
        <Building2 className="size-5 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  );
}

/** Barre segmentée : une case par étape, pleine jusqu'à l'étape en cours ; rouge pâle si non retenue. */
export function StepTrack({ status, hasContract, className }) {
  const rejected = status === "rejected";
  const { steps, index } = stepInfo(status, hasContract);
  return (
    <span className={cn("flex gap-1", className)} aria-hidden="true">
      {steps.map((s, i) => (
        <span
          key={s}
          className={cn(
            "h-1.5 flex-1 rounded-full transition-colors duration-300",
            rejected ? "bg-red-500/25" : i <= index ? "bg-primary" : "bg-muted",
          )}
        />
      ))}
    </span>
  );
}

/**
 * Frise verticale des étapes, datées d'après l'historique. Étapes passées :
 * coche ; étape en cours : anneau et explication ; à venir : grisées.
 * Non retenue : la frise s'arrête à la dernière étape atteinte, puis une
 * étape rouge.
 */
export function StepTimeline({ status, hasContract, events, createdAt, explanation }) {
  const rejected = status === "rejected";
  // Date de chaque statut : le plus récent passage
  const dateOf = {};
  for (const e of events) if (!dateOf[e.status] || e.created_at > dateOf[e.status]) dateOf[e.status] = e.created_at;
  dateOf.applied ??= createdAt;

  let steps;
  let current;
  if (rejected) {
    // Dernière étape atteinte avant le refus
    const reached = events
      .filter((e) => e.status !== "rejected")
      .sort((x, y) => new Date(y.created_at) - new Date(x.created_at))[0]?.status;
    const path = applicationPath(reached ?? "applied", hasContract);
    const last = Math.max(0, path.indexOf(reached ?? "applied"));
    steps = [...path.slice(0, last + 1), "rejected"];
    current = steps.length - 1;
  } else {
    const info = stepInfo(status, hasContract);
    steps = info.steps;
    current = info.index;
  }

  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => {
        const done = i < current;
        const now = i === current;
        const isReject = s === "rejected";
        const finished = now && !isReject && i === steps.length - 1;
        return (
          <li key={s} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < steps.length - 1 && (
              <span
                className={cn(
                  "absolute top-7 bottom-1 left-[13px] w-0.5 rounded-full",
                  done ? "bg-primary" : "bg-border",
                )}
                aria-hidden="true"
              />
            )}
            <span
              className={cn(
                "relative flex size-7 shrink-0 items-center justify-center rounded-full",
                isReject
                  ? "bg-red-500 text-white"
                  : done || finished
                    ? "bg-primary text-primary-foreground"
                    : now
                      ? "bg-background ring-2 ring-primary"
                      : "bg-muted",
              )}
            >
              {isReject ? (
                <X className="size-3.5" aria-hidden="true" />
              ) : done || finished ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : now ? (
                <span className="size-2 rounded-full bg-primary" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p
                  className={cn(
                    "font-medium text-[0.9375rem]",
                    !done && !now && "text-muted-foreground",
                    isReject && "text-red-600 dark:text-red-400",
                  )}
                >
                  {isReject ? APPLICATION_STATUS.rejected.label : STEP_LABEL[s]}
                  {now && <span className="sr-only"> (étape actuelle)</span>}
                </p>
                {(done || now) && dateOf[s] && (
                  <span className="text-muted-foreground text-xs tabular-nums">{formatDate(dateOf[s])}</span>
                )}
              </div>
              {now && explanation && (
                <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{explanation}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
