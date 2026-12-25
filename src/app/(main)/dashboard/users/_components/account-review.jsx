"use client";

/**
 * Validation d'un compte (candidat, entreprise, centre) : encart « Statut du
 * compte » en tête de fiche — séparé des documents — et récapitulatif des
 * documents attendus dans la modale de décision.
 */

import { useEffect, useState } from "react";

import { Check, Clock, Minus, RotateCw, UserCheck, X } from "lucide-react";

import { Meter } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { getJobDocumentChecklist } from "@/lib/candidate/job-documents";
import { supabase } from "@/lib/supabase/supabaseClient";
import { getCurrentCenterDocument } from "@/lib/training/center";
import { cn } from "@/lib/utils";

import { ReviewNote, ReviewSection } from "./review-dialog";

/** États d'un document attendu : libellé, ton, icône ; « done » = compte comme validé. */
const STATES = {
  verified: { label: "Validé", tone: "text-green-700 dark:text-green-400 bg-green-500/12", icon: Check, done: true },
  declared: { label: "Déclaré", tone: "text-sky-700 dark:text-sky-300 bg-sky-500/12", icon: Check, done: true },
  pending: { label: "À vérifier", tone: "text-amber-700 dark:text-amber-300 bg-amber-500/12", icon: Clock },
  rejected: { label: "Refusé", tone: "text-red-700 dark:text-red-400 bg-red-500/12", icon: X },
  expired: { label: "Expiré", tone: "text-red-700 dark:text-red-400 bg-red-500/12", icon: RotateCw },
  undated: { label: "Date manquante", tone: "text-amber-700 dark:text-amber-300 bg-amber-500/12", icon: Clock },
  missing: { label: "Non envoyé", tone: "text-muted-foreground bg-muted", icon: Minus },
};

const isPast = (d) => !!d && new Date(d).getTime() <= Date.now();

/** Nombre de documents validés sur le total attendu. */
export function recapSummary(groups) {
  const items = (groups ?? []).flatMap((g) => g.items);
  const done = items.filter((i) => STATES[i.state]?.done).length;
  return { done, total: items.length, todo: items.filter((i) => !STATES[i.state]?.done) };
}

// ─── Documents attendus par type de compte ───────────────────────────────────

const docState = (status, { expiresAt } = {}) => {
  if (!status) return "missing";
  if (status === "verified" && isPast(expiresAt)) return "expired";
  return STATES[status] ? status : "pending";
};

/** Entreprise : K-BIS, signature et tampon (comme les relances du dossier). */
export function companyRecap(company) {
  return [
    {
      title: "Documents de l'entreprise",
      items: [
        {
          key: "kbis",
          label: "Extrait K-BIS",
          state: company.kbis_url ? docState(company.kbis_verification_status) : "missing",
        },
        { key: "signature", label: "Signature", state: docState(company.signature_status) },
        { key: "stamp", label: "Tampon", state: docState(company.stamp_status) },
      ],
    },
  ];
}

/** Centre : les documents légaux exigés, document courant de chaque type. */
export function centerRecap(definitions, documents) {
  return [
    {
      title: "Documents légaux",
      items: definitions.map((def) => {
        const doc = getCurrentCenterDocument(documents, def.code);
        return {
          key: def.code,
          label: def.label,
          state: doc ? docState(doc.status, { expiresAt: doc.expires_at }) : "missing",
          hint: doc?.status === "rejected" ? doc.rejection_reason : null,
        };
      }),
    },
  ];
}

/**
 * Candidat : identité, sécurité sociale, signature, puis documents de chaque
 * métier (sauf débutant). Les documents pro sont lus à l'ouverture.
 */
export function useCandidateRecap(profile, version = 0) {
  // Documents rattachés à l'id lu : changer de fiche n'affiche pas ceux du précédent
  const [loaded, setLoaded] = useState({ id: null, docs: [] });
  const id = profile?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` relit les documents après chaque décision
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    Promise.all([
      supabase.from("user_cnaps_cards").select("*").eq("user_id", id),
      supabase.from("user_diplomas").select("*").eq("user_id", id),
      supabase.from("user_certifications").select("*").eq("user_id", id),
    ]).then(([cnaps, diplomas, certs]) => {
      if (cancelled) return;
      setLoaded({
        id,
        docs: [
          ...(cnaps.data ?? []).map((d) => ({ ...d, _category: "cnaps" })),
          ...(diplomas.data ?? []).map((d) => ({ ...d, _category: "diploma" })),
          ...(certs.data ?? []).map((d) => ({ ...d, _category: "certification" })),
        ],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  if (!profile) return null;
  const identity = {
    title: "Identité",
    items: [
      {
        key: "id",
        label: "Pièce d'identité",
        state: profile.id_type
          ? docState(profile.id_verification_status, { expiresAt: profile.id_validity_date })
          : "missing",
      },
      {
        key: "social",
        label: "Sécurité sociale",
        state: docState(profile.social_security_verification_status),
      },
      { key: "signature", label: "Signature", state: docState(profile.signature_status) },
    ],
  };
  if (profile.is_beginner) return { groups: [identity], loading: false };
  if (loaded.id !== id) return { groups: [identity], loading: true };
  const jobs = getJobDocumentChecklist(profile.job_categories, loaded.docs, profile.driving_licenses).map((job) => ({
    title: job.name ? `${job.label} · ${job.name}` : job.label,
    items: job.items.map((item) => ({
      key: `${job.id}:${item.key}`,
      label: item.label,
      state: item.state === "ok" ? "verified" : item.state,
      hint: item.note,
    })),
  }));
  return { groups: [identity, ...jobs], loading: false, noJobs: jobs.length === 0 };
}

// ─── Affichage ───────────────────────────────────────────────────────────────

function StatePill({ state }) {
  const s = STATES[state] ?? STATES.missing;
  const Icon = s.icon;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium text-xs",
        s.tone,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {s.label}
    </span>
  );
}

/**
 * Récapitulatif des documents attendus, en lecture seule, dans la modale de
 * décision du compte : ce qui est validé, à vérifier, refusé, expiré ou absent.
 */
export function DocumentRecap({ groups, loading, note }) {
  const { done, total, todo } = recapSummary(groups);
  return (
    <ReviewSection title="Documents attendus">
      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-medium text-sm">
            {loading ? "Chargement des documents…" : `${done} sur ${total} validé${done > 1 ? "s" : ""}`}
          </p>
          {!loading && total > 0 && done === total && (
            <span className="font-medium text-green-700 text-xs dark:text-green-400">Dossier complet</span>
          )}
        </div>
        <Meter value={done} max={total || 1} label="Documents validés" goal />
        {groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-1">
            <p className="pt-1 font-medium text-muted-foreground text-xs">{g.title}</p>
            {g.items.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun document exigé.</p>
            ) : (
              <ul className="flex flex-col">
                {g.items.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{item.label}</span>
                      {item.hint && <span className="block text-muted-foreground text-xs">{item.hint}</span>}
                    </span>
                    <StatePill state={item.state} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
      {!loading && todo.length > 0 && (
        <ReviewNote tone="warning">
          {todo.length === 1 ? "1 document n'est pas validé" : `${todo.length} documents ne sont pas validés`} :
          vérifiez-
          {todo.length === 1 ? "le" : "les"} avant de valider le compte.
        </ReviewNote>
      )}
    </ReviewSection>
  );
}

/**
 * Encart « Statut du compte » en tête de fiche : statut, avancement des
 * documents attendus et bouton vers la modale de décision.
 */
export function AccountStatusPanel({ status, hint, groups, loading, onReview, readOnly, disabledHint }) {
  const { done, total } = recapSummary(groups);
  const pending = status?.chip === "pending";
  return (
    <section
      aria-label="Statut du compte"
      className="mx-6 mb-6 rounded-2xl border border-border/60 bg-card p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            pending ? "bg-amber-500/12 text-amber-700 dark:text-amber-300" : "bg-primary/10 text-primary",
          )}
        >
          <UserCheck className="size-[1.125rem]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground text-xs">Statut du compte</p>
          <p className="font-semibold text-[0.9375rem]">{status?.label ?? "Non défini"}</p>
        </div>
        {onReview ? (
          <Button
            size="sm"
            className="rounded-full"
            variant={pending && !readOnly ? "default" : "outline"}
            onClick={onReview}
          >
            {readOnly ? "Voir le dossier" : pending ? "Examiner et valider" : "Changer le statut"}
          </Button>
        ) : null}
      </div>
      {total > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-muted-foreground">Documents attendus</span>
            <span className="font-medium tabular-nums">{loading ? "…" : `${done} / ${total} validés`}</span>
          </div>
          <Meter value={loading ? 0 : done} max={total} label="Documents validés" goal />
        </div>
      )}
      {(disabledHint || hint) && <p className="mt-2 text-muted-foreground text-xs">{disabledHint || hint}</p>}
    </section>
  );
}
