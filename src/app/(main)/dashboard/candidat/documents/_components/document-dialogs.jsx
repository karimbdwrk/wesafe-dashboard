"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Check, FileText, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORY } from "@/constants/categories";
import { COUNTRIES, getCountryByCode, normalizeCountry } from "@/constants/countries";
import {
  fileError,
  formatSsn,
  ID_TYPES,
  isDuplicateProDoc,
  PRO_DOC_CATEGORIES,
  proDocCategory,
  proDocExpiry,
  SOCIAL_DOC_TYPES,
  saveJobCategories,
  submitIdentity,
  submitProDoc,
  submitSocialSecurity,
} from "@/lib/candidate/documents";
import {
  isSsiapDiploma,
  needsRenewalProof,
  SSIAP_HOURS_OPTIONS,
  SSIAP_HOURS_QUESTION,
  SSIAP_RENEWAL_TYPES,
  ssiapAdvice,
  ssiapExpiry,
  ssiapPhase,
} from "@/lib/candidate/ssiap";
import { logActivity } from "@/lib/supabase/activity";
import { cn } from "@/lib/utils";

import { Segmented } from "../../../_components/space-ui";

const longDate = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Choix d'un fichier (photo ou PDF) avec aperçu ; sur téléphone, propose aussi l'appareil photo. */
export function FilePicker({ label, hint, file, onChange, pdf = false }) {
  const id = useId();
  const inputRef = useRef(null);
  const preview = useMemo(() => (file?.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const err = fileError(f, { pdf });
    if (err) return toast.error(err);
    onChange(f);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        ref={inputRef}
        type="file"
        accept={pdf ? "image/jpeg,image/png,image/webp,application/pdf" : "image/jpeg,image/png,image/webp"}
        className="sr-only"
        onChange={pick}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-border/70 p-2.5">
          {preview ? (
            // biome-ignore lint/performance/noImgElement: aperçu local (blob:)
            <img src={preview} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted">
              <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
            </span>
          )}
          <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={() => inputRef.current?.click()}
          >
            Changer
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 rounded-full"
            aria-label="Retirer le fichier"
            onClick={() => onChange(null)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex flex-col items-center gap-1.5 rounded-xl border border-border/80 border-dashed px-4 py-6 text-center outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 active:bg-muted"
        >
          <ImagePlus className="size-5 text-muted-foreground" aria-hidden="true" />
          <span className="font-medium text-sm">Choisir une photo{pdf ? " ou un PDF" : ""}</span>
          <span className="text-muted-foreground text-xs">{hint ?? "Nette, entière et lisible · 10 Mo maximum"}</span>
        </button>
      )}
    </div>
  );
}

function SubmitButton({ busy, disabled, children }) {
  return (
    <Button type="submit" className="rounded-full" disabled={busy || disabled}>
      {busy && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
      {children}
    </Button>
  );
}

// ─── Pièce d'identité ──────────────────────────────────────────────────────

/** Nationalité (titre de séjour) : saisie avec suggestions, comme l'app. */
function NationalityField({ value, onChange }) {
  const [query, setQuery] = useState(getCountryByCode(value)?.name ?? "");
  const [open, setOpen] = useState(false);
  const needle = normalizeCountry(query.trim());
  const matches =
    needle.length < 2
      ? []
      : COUNTRIES.map((c) => {
          const name = normalizeCountry(c.name);
          const rank =
            c.code.toLowerCase() === needle ? 0 : name.startsWith(needle) ? 1 : name.includes(needle) ? 2 : -1;
          return { c, rank };
        })
          .filter((m) => m.rank >= 0)
          .sort((a, b) => a.rank - b.rank)
          .slice(0, 8)
          .map((m) => m.c);

  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor="nationality">Nationalité</Label>
      <Input
        id="nationality"
        autoComplete="off"
        value={query}
        placeholder="Algérie, Maroc, Sénégal…"
        onChange={(e) => {
          setQuery(e.target.value);
          onChange(null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && matches.length > 0 && (
        <ul className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-md">
          {matches.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(c.code);
                  setQuery(c.name);
                  setOpen(false);
                }}
              >
                {c.name}
                {value === c.code && <Check className="size-3.5" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function IdentityDialog({ open, onOpenChange, candidateId, nationality, onDone }) {
  const [type, setType] = useState("national_id");
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [date, setDate] = useState("");
  const [nat, setNat] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType("national_id");
    setFront(null);
    setBack(null);
    setDate("");
    setNat(nationality && nationality !== "FR" ? nationality : null);
  }, [open, nationality]);

  const needsBack = ID_TYPES.find((t) => t.value === type)?.needsBack;
  const today = new Date().toISOString().slice(0, 10);
  const missing = !front
    ? type === "passport"
      ? "Ajoutez la photo de votre passeport."
      : "Ajoutez le recto de votre pièce."
    : needsBack && !back
      ? "Ajoutez le verso de votre pièce."
      : !date
        ? "Indiquez la date d'expiration du document."
        : type === "residence_permit" && !nat
          ? "Choisissez votre nationalité dans la liste."
          : null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (missing) return toast.error(missing);
    if (date <= today) return toast.error("Ce document est expiré : envoyez une pièce en cours de validité.");
    setBusy(true);
    try {
      await submitIdentity({
        candidateId,
        type,
        front,
        back: needsBack ? back : null,
        validityDate: date,
        nationality: nat,
      });
      logActivity(candidateId, "submit_id_document", { type });
      toast.success("Pièce d'identité envoyée.", { description: "Notre équipe la vérifie." });
      onOpenChange(false);
      onDone();
    } catch (err) {
      console.error("[candidat] pièce d'identité :", err);
      toast.error("L'envoi n'a pas abouti. Réessayez.", { description: err?.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Pièce d&apos;identité</DialogTitle>
          <DialogDescription>
            Photo nette du document entier, sans reflet. Elle n&apos;est visible que par l&apos;équipe WeSafe et par les
            entreprises qui vous embauchent.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Segmented
            label="Type de pièce"
            value={type}
            onChange={(v) => {
              setType(v);
              setFront(null);
              setBack(null);
            }}
            options={ID_TYPES.map((t) => ({
              key: t.value,
              label: t.label.replace("Carte nationale d'identité", "Carte d'identité"),
            }))}
          />
          {type === "residence_permit" && <NationalityField value={nat} onChange={setNat} />}
          <div className={cn("grid gap-4", needsBack && "sm:grid-cols-2")}>
            <FilePicker
              label={type === "passport" ? "Page photo du passeport" : "Recto"}
              file={front}
              onChange={setFront}
            />
            {needsBack && <FilePicker label="Verso" file={back} onChange={setBack} />}
          </div>
          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="id-validity">Date d&apos;expiration</Label>
            <Input id="id-validity" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          {missing && <p className="text-muted-foreground text-sm">{missing}</p>}
          <SubmitButton busy={busy} disabled={!!missing}>
            Envoyer pour vérification
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Sécurité sociale ──────────────────────────────────────────────────────

export function SocialSecurityDialog({ open, onOpenChange, candidateId, savedSsn, onDone }) {
  const [type, setType] = useState("carte_vitale");
  const [file, setFile] = useState(null);
  const [ssn, setSsn] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType("carte_vitale");
    setFile(null);
    setSsn(savedSsn ? formatSsn(savedSsn) : "");
  }, [open, savedSsn]);

  const digits = ssn.replace(/\D/g, "");
  const missing = !file
    ? "Ajoutez la photo du document."
    : digits.length !== 15
      ? `Saisissez votre numéro de sécurité sociale (15 chiffres, ${digits.length}/15).`
      : null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (missing) return toast.error(missing);
    setBusy(true);
    try {
      await submitSocialSecurity({ candidateId, type, file, ssn: ssn.trim() });
      logActivity(candidateId, "submit_social_security_document", { type });
      toast.success("Justificatif envoyé.", { description: "Notre équipe le vérifie." });
      onOpenChange(false);
      onDone();
    } catch (err) {
      console.error("[candidat] sécurité sociale :", err);
      toast.error("L'envoi n'a pas abouti. Réessayez.", { description: err?.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Sécurité sociale</DialogTitle>
          <DialogDescription>
            Nécessaire pour établir vos contrats. Votre numéro n&apos;est lisible que par vous, l&apos;équipe WeSafe et
            l&apos;entreprise qui vous embauche.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Segmented
            label="Justificatif"
            value={type}
            onChange={setType}
            options={SOCIAL_DOC_TYPES.map((t) => ({ key: t.value, label: t.label }))}
          />
          <FilePicker
            label={type === "carte_vitale" ? "Carte Vitale (face avec votre nom)" : "Attestation de droits"}
            file={file}
            onChange={setFile}
          />
          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="ssn">Numéro de sécurité sociale</Label>
            <Input
              id="ssn"
              inputMode="numeric"
              autoComplete="off"
              placeholder="1 85 05 78 006 084 36"
              value={ssn}
              onChange={(e) => setSsn(formatSsn(e.target.value))}
              className="tabular-nums"
            />
          </div>
          {missing && <p className="text-muted-foreground text-sm">{missing}</p>}
          <SubmitButton busy={busy} disabled={!!missing}>
            Envoyer pour vérification
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Carte CNAPS, diplôme, certification ───────────────────────────────────

/** SSIAP déjà au dossier avec une échéance au moins aussi lointaine ? (une attestation plus récente est acceptée) */
function isDuplicateSsiap(docs, type, newExpiry) {
  return docs.some(
    (d) =>
      d._category === "diploma" &&
      String(d.type).toUpperCase() === type.code &&
      d.status !== "rejected" &&
      (!d.expires_at || !newExpiry || new Date(d.expires_at) >= newExpiry),
  );
}

const EMPTY_SSIAP = { hasProof: "", proofType: "", proofDate: "", proofFile: null, hours: "" };

const ADVICE_CLASS = {
  danger: "bg-red-500/10 text-red-700 dark:text-red-300",
  warning: "bg-amber-500/12 text-amber-800 dark:text-amber-200",
  info: "bg-primary/8 text-foreground",
};

/**
 * SSIAP 1/2/3 : dernière attestation si le diplôme a plus de 3 ans, échéance
 * calculée, question des heures à 6 mois de l'échéance (src/lib/candidate/ssiap.js).
 */
function SsiapFields({ obtainedAt, value, onChange }) {
  const today = new Date().toISOString().slice(0, 10);
  const set = (patch) => onChange({ ...value, ...patch });
  const needsProof = needsRenewalProof(obtainedAt);
  const proofDate = needsProof && value.hasProof === "yes" ? value.proofDate : null;
  const expiry = obtainedAt ? ssiapExpiry(obtainedAt, proofDate) : null;
  const phase = ssiapPhase(expiry);
  const advice = phase === "soon" && !value.hours ? null : ssiapAdvice(expiry, value.hours);

  return (
    <>
      {needsProof && (
        <fieldset className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-4">
          <legend className="sr-only">Dernière attestation</legend>
          <div className="flex flex-col gap-1">
            <p className="font-medium text-sm">Dernière attestation de recyclage ou de remise à niveau</p>
            <p className="text-muted-foreground text-xs">
              Votre diplôme a plus de 3 ans : l&apos;échéance se calcule à partir de votre dernière attestation.
            </p>
          </div>
          <Segmented
            label="Avez-vous une attestation ?"
            value={value.hasProof || null}
            onChange={(v) => set({ hasProof: v, hours: "" })}
            options={[
              { key: "yes", label: "J'en ai une" },
              { key: "no", label: "Je n'en ai pas" },
            ]}
          />
          {value.hasProof === "yes" && (
            <>
              <Segmented
                label="Type de l'attestation"
                value={value.proofType || null}
                onChange={(v) => set({ proofType: v })}
                options={SSIAP_RENEWAL_TYPES}
              />
              <div className="flex flex-col gap-1.5 sm:max-w-xs">
                <Label htmlFor="ssiap-proof-date">Date de l&apos;attestation</Label>
                <Input
                  id="ssiap-proof-date"
                  type="date"
                  min={obtainedAt || undefined}
                  max={today}
                  value={value.proofDate}
                  onChange={(e) => set({ proofDate: e.target.value, hours: "" })}
                />
              </div>
              <FilePicker label="Attestation" file={value.proofFile} onChange={(f) => set({ proofFile: f })} pdf />
            </>
          )}
          {value.hasProof === "no" && (
            <p className="text-muted-foreground text-xs">
              Vous pouvez continuer : l&apos;échéance est calculée à partir de la date du diplôme.
            </p>
          )}
        </fieldset>
      )}

      {expiry && (!needsProof || value.hasProof) && (
        <div className="flex flex-col gap-3">
          <p className={cn("text-sm", phase === "expired" ? "text-destructive" : "text-muted-foreground")}>
            {phase === "expired" ? "Échéance dépassée depuis le " : "Échéance : "}
            <span className="font-medium">{longDate(expiry)}</span> (document le plus récent + 3 ans).
          </p>
          {phase === "soon" && (
            <div className="flex flex-col gap-2">
              <p className="font-medium text-sm">{SSIAP_HOURS_QUESTION}</p>
              <Segmented
                label="Heures en poste SSIAP"
                value={value.hours || null}
                onChange={(v) => set({ hours: v })}
                options={SSIAP_HOURS_OPTIONS}
              />
            </div>
          )}
          {advice && (
            <p className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", ADVICE_CLASS[advice.tone])}>
              <span className="font-medium">{advice.label}.</span> {advice.detail}
            </p>
          )}
        </div>
      )}
    </>
  );
}

export function ProDocDialog({
  open,
  onOpenChange,
  candidateId,
  docs,
  initialCategory,
  initialType,
  isBeginner,
  onDone,
}) {
  const [category, setCategory] = useState("cnaps");
  const [typeCode, setTypeCode] = useState("");
  const [file, setFile] = useState(null);
  const [number, setNumber] = useState("");
  const [date, setDate] = useState("");
  const [ssiap, setSsiap] = useState(EMPTY_SSIAP);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const start = initialCategory ?? "cnaps";
    setCategory(start);
    // Document précis demandé (colonne Métiers) : présélectionné s'il existe dans la liste
    const code = String(initialType ?? "").toUpperCase();
    setTypeCode(proDocCategory(start).types.some((t) => t.code === code) ? code : "");
    setFile(null);
    setNumber("");
    setDate("");
    setSsiap(EMPTY_SSIAP);
  }, [open, initialCategory, initialType]);

  const cat = proDocCategory(category);
  const type = cat.types.find((t) => t.code === typeCode) ?? null;
  const renewal = type?.renewal ?? null;
  // Carte CNAPS : fin de validité exigée par la base (expires_at non nul)
  const dateRequired = !!renewal || category === "cnaps";
  const expiry = renewal && date ? proDocExpiry(type, date) : null;
  const today = new Date().toISOString().slice(0, 10);

  // SSIAP 1/2/3 : date d'obtention, dernière attestation, échéance, heures en poste
  const isSsiap = category === "diploma" && isSsiapDiploma(typeCode);
  const ssiapNeedsProof = isSsiap && needsRenewalProof(date);
  const ssiapProof = ssiapNeedsProof && ssiap.hasProof === "yes";
  const ssiapEnd = isSsiap && date ? ssiapExpiry(date, ssiapProof ? ssiap.proofDate || null : null) : null;
  const ssiapMissing = !isSsiap
    ? null
    : !date
      ? "Indiquez la date d'obtention du diplôme."
      : date > today
        ? "La date d'obtention ne peut pas être dans le futur."
        : ssiapNeedsProof && !ssiap.hasProof
          ? "Indiquez si vous avez une attestation de recyclage ou de remise à niveau."
          : ssiapProof && !ssiap.proofType
            ? "Choisissez le type de l'attestation."
            : ssiapProof && !ssiap.proofDate
              ? "Indiquez la date de l'attestation."
              : ssiapProof && ssiap.proofDate > today
                ? "La date de l'attestation ne peut pas être dans le futur."
                : ssiapProof && ssiap.proofDate < date
                  ? "L'attestation ne peut pas être antérieure au diplôme."
                  : ssiapProof && !ssiap.proofFile
                    ? "Ajoutez le fichier de l'attestation."
                    : ssiapPhase(ssiapEnd) === "soon" && !ssiap.hours
                      ? "Répondez à la question sur vos heures en poste."
                      : null;

  const missing = !type
    ? `Choisissez ${category === "cnaps" ? "l'activité de la carte" : category === "diploma" ? "le diplôme" : "la certification"}.`
    : ssiapMissing
      ? ssiapMissing
      : category === "cnaps" && number.length !== 7
        ? `Saisissez les 7 derniers chiffres du numéro de carte (${number.length}/7).`
        : dateRequired && !date
          ? renewal
            ? `Indiquez la date d'obtention ou du dernier ${renewal.label}.`
            : "Indiquez la date de fin de validité de la carte."
          : !file
            ? "Ajoutez une photo ou un PDF du document."
            : null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (missing) return toast.error(missing);
    if (isSsiap ? isDuplicateSsiap(docs, type, ssiapEnd) : isDuplicateProDoc(docs, category, type, date)) {
      return toast.error("Ce document est déjà dans votre dossier.");
    }
    setBusy(true);
    try {
      await submitProDoc({
        candidateId,
        category,
        type,
        file,
        number,
        date: isSsiap ? null : date || null,
        ssiap: isSsiap
          ? {
              obtainedAt: date,
              renewal: ssiapProof ? { type: ssiap.proofType, date: ssiap.proofDate, file: ssiap.proofFile } : null,
              hours: ssiapPhase(ssiapEnd) === "soon" ? ssiap.hours : null,
            }
          : null,
      });
      logActivity(candidateId, "submit_prodoc", { category, type: type.code });
      toast.success("Document envoyé.", {
        description:
          category === "cnaps" && isBeginner
            ? "Notre équipe le vérifie. Pensez à désactiver « Je débute » dans votre profil pour pouvoir postuler."
            : "Notre équipe le vérifie.",
      });
      onOpenChange(false);
      onDone();
    } catch (err) {
      console.error("[candidat] document pro :", err);
      toast.error("L'envoi n'a pas abouti. Réessayez.", { description: err?.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ajouter un document</DialogTitle>
          <DialogDescription>
            Vérifié par l&apos;équipe WeSafe avant d&apos;apparaître sur votre profil.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Segmented
            label="Type de document"
            value={category}
            onChange={(v) => {
              setCategory(v);
              setTypeCode("");
              setDate("");
              setSsiap(EMPTY_SSIAP);
            }}
            options={PRO_DOC_CATEGORIES.map((c) => ({ key: c.key, label: c.short }))}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="prodoc-type">{cat.label}</Label>
            <Select
              value={typeCode}
              onValueChange={(v) => {
                setTypeCode(v);
                setDate("");
                setSsiap(EMPTY_SSIAP);
              }}
            >
              <SelectTrigger id="prodoc-type" className="w-full">
                <SelectValue placeholder="Choisir">
                  {type ? (type.acronym ? `${type.acronym} · ${type.name}` : type.name) : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {cat.types.map((t) => (
                  <SelectItem key={t.code} value={t.code}>
                    {t.acronym ? `${t.acronym} · ${t.name}` : t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">{cat.hint}</p>
          </div>
          {category === "cnaps" && (
            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label htmlFor="cnaps-number">Numéro de carte (7 derniers chiffres)</Label>
              <Input
                id="cnaps-number"
                inputMode="numeric"
                autoComplete="off"
                placeholder="1234567"
                value={number}
                onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 7))}
                className="tabular-nums"
              />
            </div>
          )}
          {isSsiap && (
            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label htmlFor="ssiap-obtained">Date d&apos;obtention du diplôme</Label>
              <Input
                id="ssiap-obtained"
                type="date"
                max={today}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSsiap((v) => ({ ...v, hours: "" }));
                }}
              />
            </div>
          )}
          {type?.validity_years && !isSsiap ? (
            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label htmlFor="prodoc-date">
                {renewal ? (
                  "Obtenu le"
                ) : dateRequired ? (
                  "Fin de validité"
                ) : (
                  <>
                    Fin de validité <span className="font-normal text-muted-foreground">(facultatif)</span>
                  </>
                )}
              </Label>
              <Input
                id="prodoc-date"
                type="date"
                max={renewal ? today : undefined}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              {renewal && (
                <p
                  className={cn(
                    "text-xs",
                    expiry && expiry <= new Date() ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {expiry
                    ? expiry <= new Date()
                      ? `Ce certificat a expiré le ${longDate(expiry)}. Pour le retrouver, suivez un ${renewal.label} : vous pouvez tout de même l'enregistrer.`
                      : `Valable jusqu'au ${longDate(expiry)}. Indiquez la date de votre dernier ${renewal.label} si vous en avez suivi un.`
                    : `Date figurant sur votre certificat, ou celle de votre dernier ${renewal.label} : l'échéance (${type.validity_years} ans) est calculée automatiquement.`}
                </p>
              )}
            </div>
          ) : null}
          <FilePicker label={category === "diploma" ? "Diplôme" : "Document"} file={file} onChange={setFile} pdf />
          {isSsiap && date && date <= today && <SsiapFields obtainedAt={date} value={ssiap} onChange={setSsiap} />}
          {missing && <p className="text-muted-foreground text-sm">{missing}</p>}
          <SubmitButton busy={busy} disabled={!!missing}>
            Envoyer pour vérification
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Métiers ───────────────────────────────────────────────────────────────

const JOB_GROUP_LABELS = {
  surveillance_humaine: "Surveillance humaine",
  securite_incendie: "Sécurité incendie",
  cynophile: "Cynophile",
  protection_rapprochee: "Protection rapprochée",
  videoprotection: "Surveillance technique",
  surete_aeroportuaire: "Sûreté aéroportuaire",
  transport_fonds: "Transport de fonds",
  formation: "Formation",
};

const JOB_GROUPS = [...new Set(CATEGORY.map((c) => c.category))].map((g) => [
  g,
  CATEGORY.filter((c) => c.category === g),
]);

export function JobsDialog({ open, onOpenChange, candidateId, jobIds, onDone }) {
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSelected(jobIds ?? []);
  }, [open, jobIds]);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveJobCategories(candidateId, selected);
      toast.success("Métiers enregistrés.");
      onOpenChange(false);
      onDone();
    } catch (err) {
      toast.error("Impossible d'enregistrer vos métiers.", { description: err?.message });
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mes métiers</DialogTitle>
          <DialogDescription>
            Les offres vous sont proposées selon vos métiers, et WeSafe vous indique les documents à fournir pour
            chacun.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {JOB_GROUPS.map(([group, jobs]) => (
            <fieldset key={group} className="flex flex-col gap-2">
              <legend className="mb-2 font-medium text-sm">{JOB_GROUP_LABELS[group] ?? group}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {jobs.map((j) => {
                  const on = selected.includes(j.id);
                  return (
                    <button
                      key={j.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(j.id)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0",
                        on ? "border-primary bg-primary/8" : "border-border/80 hover:bg-muted/60",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-[1.125rem] shrink-0 items-center justify-center rounded-[5px] border transition-colors",
                          on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
                        )}
                        aria-hidden="true"
                      >
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0">
                        <span className={cn("block font-semibold text-sm", on && "text-primary")}>{j.acronym}</span>
                        <span className="block text-muted-foreground text-xs leading-snug">{j.name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <SubmitButton busy={busy}>
            {selected.length
              ? `Enregistrer ${selected.length > 1 ? `mes ${selected.length} métiers` : "ce métier"}`
              : "Enregistrer"}
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
