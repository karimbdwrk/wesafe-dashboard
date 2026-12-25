"use client";

import { useId, useState } from "react";

import { Ban, Check, Clock, FileText, Maximize2, X } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAdminAccess } from "@/lib/admin-access";
import { ACTION_LABELS, can, moduleLabel } from "@/lib/admin-permissions";
import { previewDocument } from "@/lib/document-viewer";
import { cn } from "@/lib/utils";

/*
 * Modales de vérification du back-office (identité, sécurité sociale,
 * signature, tampon, K-BIS, documents pro, statut du compte).
 * Même anatomie partout : en-tête (pictogramme, titre, personne concernée),
 * le document en grand, les informations utiles, la décision en contrôle
 * segmenté, puis Annuler / Enregistrer en pied fixe.
 */

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.25 };

const IMAGE_RE = /\.(jpe?g|png|gif|webp|avif|bmp|heic|tiff?)(\?|$)/i;
const PDF_RE = /\.pdf(\?|$)/i;

/** Nature du fichier d'après le chemin stocké (l'URL signée garde l'extension). */
export function fileKind(path) {
  if (!path) return null;
  if (PDF_RE.test(path)) return "pdf";
  if (IMAGE_RE.test(path)) return "image";
  return "file";
}

// ─── Décision ────────────────────────────────────────────────────────────────

const TONES = {
  pending: { icon: Clock, active: "bg-amber-500/12 text-amber-700 ring-amber-500/40 dark:text-amber-300" },
  verified: { icon: Check, active: "bg-green-500/12 text-green-700 ring-green-500/40 dark:text-green-400" },
  active: { icon: Check, active: "bg-green-500/12 text-green-700 ring-green-500/40 dark:text-green-400" },
  rejected: { icon: X, active: "bg-red-500/12 text-red-700 ring-red-500/40 dark:text-red-400" },
  suspended: { icon: Ban, active: "bg-orange-500/12 text-orange-700 ring-orange-500/40 dark:text-orange-300" },
};

/** Options de décision d'un justificatif, accordées au genre du document. */
export function documentDecisions({ feminine = false } = {}) {
  const e = feminine ? "e" : "";
  return [
    { key: "pending", label: "À vérifier" },
    { key: "verified", label: `Validé${e}` },
    { key: "rejected", label: `Refusé${e}` },
  ];
}

/**
 * Contrôle segmenté de décision : une tuile par statut, teintée quand elle est
 * choisie. Le statut enregistré est signalé par « actuel ».
 */
export function DecisionPicker({ value, onChange, options, current, label = "Décision" }) {
  const id = useId();
  return (
    <ReviewSection title={label}>
      <MotionConfig reducedMotion="user">
        <div
          role="radiogroup"
          aria-label={label}
          className="grid gap-1 rounded-2xl bg-muted p-1"
          style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
        >
          {options.map((o) => {
            const tone = TONES[o.key] ?? TONES.pending;
            const Icon = tone.icon;
            const selected = o.key === value;
            return (
              // biome-ignore lint/a11y/useSemanticElements: tuile de choix, pas un bouton radio natif
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(o.key)}
                className={cn(
                  "relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 font-medium text-[13px] outline-none transition-[color,opacity] focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 [-webkit-tap-highlight-color:transparent]",
                  selected ? "" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {selected && (
                  <motion.span
                    layoutId={`decision-${id}`}
                    transition={SPRING}
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-0 rounded-xl bg-background shadow-sm ring-1 dark:bg-accent",
                      tone.active,
                    )}
                  />
                )}
                <Icon className="relative size-4" aria-hidden="true" />
                <span className="relative leading-tight">{o.label}</span>
                {o.key === current && (
                  <span className="relative text-[10px] font-normal uppercase tracking-wide opacity-70">actuel</span>
                )}
              </button>
            );
          })}
        </div>
      </MotionConfig>
    </ReviewSection>
  );
}

// ─── Mise en page ────────────────────────────────────────────────────────────

/**
 * Contenu de la modale (à placer dans un <Dialog>). `onSave` peut être async :
 * le bouton passe en « Enregistrement… » le temps de l'appel.
 * `module` / `right` : droit admin exigé pour enregistrer (sinon lecture seule).
 */
export function ReviewContent({
  icon: Icon = FileText,
  title,
  subtitle,
  children,
  onSave,
  canSave = true,
  saveLabel = "Enregistrer",
  size = "md",
  module = "candidates",
  right = "validate",
}) {
  const [busy, setBusy] = useState(false);
  const access = useAdminAccess();
  const allowed = can(access, module, right);

  async function save() {
    setBusy(true);
    try {
      await onSave?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent
      showCloseButton={false}
      className={cn(
        "flex max-h-[min(92dvh,52rem)] flex-col gap-0 overflow-hidden rounded-3xl p-0 shadow-2xl",
        size === "lg" ? "sm:max-w-xl" : "sm:max-w-md",
      )}
    >
      <header className="flex items-start gap-3 px-6 pt-6 pb-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <DialogTitle className="font-semibold text-[17px] leading-snug tracking-tight">{title}</DialogTitle>
          <DialogDescription className="truncate text-muted-foreground text-sm">{subtitle || " "}</DialogDescription>
        </div>
        <DialogClose
          className="-mr-2 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60"
          aria-label="Fermer"
        >
          <X className="size-4" aria-hidden="true" />
        </DialogClose>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-6 [&>*]:shrink-0">{children}</div>

      {onSave && (
        <footer className="flex items-center justify-end gap-2 border-border/60 border-t bg-muted/30 px-6 py-3.5">
          <DialogClose className="h-9 rounded-full px-4 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60">
            Annuler
          </DialogClose>
          {!allowed && access !== undefined && (
            <p className="mr-auto text-muted-foreground text-xs">
              Lecture seule : droit « {ACTION_LABELS[right]} » sur « {moduleLabel(module)} » requis.
            </p>
          )}
          <button
            type="button"
            onClick={save}
            disabled={busy || !canSave || !allowed}
            className="h-9 min-w-32 rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm shadow-xs outline-none transition-[opacity,transform] focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
          >
            {busy ? "Enregistrement…" : saveLabel}
          </button>
        </footer>
      )}
    </DialogContent>
  );
}

/** Groupe titré à l'intérieur d'une modale. */
export function ReviewSection({ title, children, className }) {
  return (
    <section className={cn("flex flex-col gap-2", className)}>
      {title && <h3 className="px-1 font-medium text-muted-foreground text-xs uppercase tracking-wide">{title}</h3>}
      {children}
    </section>
  );
}

/** Liste groupée de faits en lecture seule : [{ label, value, tone }]. */
export function FactList({ items }) {
  const rows = items.filter((i) => i && i.value != null && i.value !== "");
  if (rows.length === 0) return null;
  return (
    <dl className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-muted/50 text-sm">
      {rows.map((i) => (
        <div key={i.label} className="flex items-center justify-between gap-4 px-4 py-2.5">
          <dt className="text-muted-foreground">{i.label}</dt>
          <dd
            className={cn(
              "text-right font-medium tabular-nums",
              i.tone === "danger" && "text-red-600 dark:text-red-400",
              i.tone === "warning" && "text-amber-700 dark:text-amber-300",
            )}
          >
            {i.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Champ libellé + contrôle. */
export function ReviewField({ label, hint, children, htmlFor }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="px-1 font-medium text-sm">
        {label}
      </label>
      {children}
      {hint && <p className="px-1 text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

export const reviewInputClass =
  "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm shadow-xs outline-none transition-[box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

/** Motif de refus ou de suspension. */
export function ReasonField({ label, value, onChange, placeholder, required }) {
  return (
    <ReviewField label={label} hint={required ? "Obligatoire : il est envoyé à l'intéressé." : undefined}>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(reviewInputClass, "h-auto resize-none py-2.5")}
      />
    </ReviewField>
  );
}

/** Encadré d'information (consigne, débutant…). */
export function ReviewNote({ children, tone = "info" }) {
  return (
    <p
      className={cn(
        "rounded-2xl px-4 py-3 text-sm leading-relaxed",
        tone === "info" && "bg-primary/8 text-foreground",
        tone === "success" && "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
        tone === "warning" && "bg-amber-500/12 text-amber-800 dark:text-amber-200",
      )}
    >
      {children}
    </p>
  );
}

// ─── Aperçu des documents ────────────────────────────────────────────────────

/**
 * Aperçu d'un justificatif : image (agrandissable), PDF intégré, ou lien.
 * `kind` se déduit du chemin stocké (fileKind) ; `paper` force un fond blanc
 * (signatures et tampons restent lisibles en mode sombre).
 */
export function DocumentPreview({ url, kind = "image", caption, loading, paper, empty = "Aucun document envoyé" }) {
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);

  let body;
  if (loading) {
    body = <div className="h-full min-h-40 w-full animate-pulse bg-muted" />;
  } else if (!url) {
    body = (
      <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-muted-foreground text-sm">
        <FileText className="size-6 opacity-40" aria-hidden="true" />
        {empty}
      </div>
    );
  } else if (kind === "pdf") {
    body = <iframe src={url} title={caption ?? "Document"} className="h-80 w-full bg-white" />;
  } else if (kind === "image" && !failed) {
    body = (
      <button
        type="button"
        onClick={() => setZoom(true)}
        className="group relative flex w-full cursor-zoom-in items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        aria-label={`Agrandir ${caption ?? "le document"}`}
      >
        {/* biome-ignore lint/performance/noImgElement: URL signée Supabase, hors optimisation Next */}
        <img
          src={url}
          alt={caption ?? "Document"}
          onError={() => setFailed(true)}
          className={cn("max-h-64 w-full object-contain", paper ? "p-4" : "")}
        />
        <span className="absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 className="size-3.5" aria-hidden="true" />
        </span>
      </button>
    );
  } else {
    body = (
      <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-muted-foreground text-sm">
        <FileText className="size-6 opacity-40" aria-hidden="true" />
        {failed ? "Aperçu indisponible" : "Aperçu non disponible pour ce format"}
      </div>
    );
  }

  return (
    <figure className="flex flex-col gap-1.5">
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl ring-1 ring-border/60",
          paper || kind === "pdf" ? "bg-white" : "bg-muted/60",
        )}
      >
        {body}
      </div>
      {(caption || (url && !loading)) && (
        <figcaption className="flex items-center justify-between gap-2 px-1 text-muted-foreground text-xs">
          <span>{caption}</span>
          {url && !loading && (
            <button
              type="button"
              onClick={() => previewDocument({ url, title: caption ?? "Document" })}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Agrandir
              <Maximize2 className="size-3" aria-hidden="true" />
            </button>
          )}
        </figcaption>
      )}

      {kind === "image" && url && (
        <Dialog open={zoom} onOpenChange={setZoom}>
          <DialogContent className="max-w-[min(64rem,calc(100%-2rem))] rounded-3xl border-0 bg-transparent p-0 shadow-none sm:max-w-[min(64rem,calc(100%-2rem))]">
            <DialogTitle className="sr-only">{caption ?? "Aperçu du document"}</DialogTitle>
            {/* biome-ignore lint/performance/noImgElement: URL signée Supabase */}
            <img
              src={url}
              alt={caption ?? "Document"}
              className={cn("max-h-[85dvh] w-full rounded-3xl object-contain", paper && "bg-white p-6")}
            />
          </DialogContent>
        </Dialog>
      )}
    </figure>
  );
}

/** Formatage court des dates (jj/mm/aaaa). */
export const frDate = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : null);

/** Ligne d'échéance : rouge si dépassée. */
export function expiryFact(iso, label = "Expire le") {
  if (!iso) return null;
  const expired = new Date(iso) < new Date();
  return {
    label: expired ? "Expiré depuis le" : label,
    value: frDate(iso),
    tone: expired ? "danger" : undefined,
  };
}
