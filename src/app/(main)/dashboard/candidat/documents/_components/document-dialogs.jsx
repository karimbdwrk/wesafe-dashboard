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
  cnapsAdvice,
  fileError,
  formatSsn,
  ID_TYPES,
  isDuplicateProDoc,
  PRO_DOC_CATEGORIES,
  proDocCategory,
  proDocExpiry,
  renewMySst,
  SOCIAL_DOC_TYPES,
  saveJobCategories,
  submitIdentity,
  submitProDoc,
  submitSocialSecurity,
} from "@/lib/candidate/documents";
import { dmy, HOBO_EMPLOYER_NOTE, hoboRecycleDate, isHoboCertification } from "@/lib/candidate/hobo";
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
import { isSstCertification, sstAdvice, sstExpiry, sstNeedsMac } from "@/lib/candidate/sst";
import { openStorageFile } from "@/lib/storage/signed-url";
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

/** SSIAP ou SST déjà au dossier avec une échéance au moins aussi lointaine ? (une attestation plus récente est acceptée) */
function isDuplicateRenewable(docs, category, type, newExpiry) {
  return docs.some(
    (d) =>
      d._category === category &&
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

/**
 * SST : dernier MAC SST si le certificat a plus de 2 ans, échéance calculée
 * et conseil (src/lib/candidate/sst.js). Même état que le SSIAP (hasProof, proofDate, proofFile).
 */
function SstFields({ obtainedAt, value, onChange }) {
  const today = new Date().toISOString().slice(0, 10);
  const set = (patch) => onChange({ ...value, ...patch });
  const needsMac = sstNeedsMac(obtainedAt);
  const macDate = needsMac && value.hasProof === "yes" ? value.proofDate : null;
  const expiry = obtainedAt ? sstExpiry(obtainedAt, macDate) : null;
  const advice = sstAdvice(expiry);
  const expired = advice?.tone === "danger";

  return (
    <>
      {needsMac && (
        <fieldset className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-4">
          <legend className="sr-only">Dernier MAC SST</legend>
          <div className="flex flex-col gap-1">
            <p className="font-medium text-sm">Dernier MAC SST</p>
            <p className="text-muted-foreground text-xs">
              Votre certificat a plus de 2 ans : l&apos;échéance se calcule à partir de votre dernier MAC SST (maintien
              et actualisation des compétences).
            </p>
          </div>
          <Segmented
            label="Avez-vous suivi un MAC SST ?"
            value={value.hasProof || null}
            onChange={(v) => set({ hasProof: v })}
            options={[
              { key: "yes", label: "J'en ai un" },
              { key: "no", label: "Je n'en ai pas" },
            ]}
          />
          {value.hasProof === "yes" && (
            <>
              <div className="flex flex-col gap-1.5 sm:max-w-xs">
                <Label htmlFor="sst-mac-date">Date du MAC SST</Label>
                <Input
                  id="sst-mac-date"
                  type="date"
                  min={obtainedAt || undefined}
                  max={today}
                  value={value.proofDate}
                  onChange={(e) => set({ proofDate: e.target.value })}
                />
              </div>
              <FilePicker
                label="Attestation MAC SST"
                file={value.proofFile}
                onChange={(f) => set({ proofFile: f })}
                pdf
              />
            </>
          )}
          {value.hasProof === "no" && (
            <p className="text-muted-foreground text-xs">
              Vous pouvez continuer : l&apos;échéance est calculée à partir de la date du certificat.
            </p>
          )}
        </fieldset>
      )}

      {expiry && (!needsMac || value.hasProof) && (
        <div className="flex flex-col gap-3">
          <p className={cn("text-sm", expired ? "text-destructive" : "text-muted-foreground")}>
            {expired ? "Échéance dépassée depuis le " : "Échéance : "}
            <span className="font-medium">{longDate(expiry)}</span> (document le plus récent + 2 ans).
          </p>
          {advice && (
            <p className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", ADVICE_CLASS[advice.tone])}>
              <span className="font-medium">{advice.label}.</span> {advice.detail}
              {expired && " Vous pouvez tout de même l'enregistrer."}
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
  const [employerFile, setEmployerFile] = useState(null); // H0B0 : titre d'habilitation (facultatif)
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEmployerFile(null);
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
  // SST : certificat + dernier MAC SST (même état `ssiap` : hasProof, proofDate, proofFile)
  const isSst = category === "certification" && isSstCertification(typeCode);
  const sstNeedsProof = isSst && sstNeedsMac(date);
  const sstProof = sstNeedsProof && ssiap.hasProof === "yes";
  const sstEnd = isSst && date ? sstExpiry(date, sstProof ? ssiap.proofDate || null : null) : null;
  // H0B0 : formation (attestation + date de fin) ; recyclage conseillé = formation + 3 ans
  const isHobo = category === "certification" && isHoboCertification(typeCode);
  const hoboRecycle = isHobo && date ? hoboRecycleDate(date) : null;
  const hoboMissing = !isHobo
    ? null
    : !date
      ? "Indiquez la date de fin de formation."
      : date > today
        ? "La date de fin de formation ne peut pas être dans le futur."
        : null;
  const sstMissing = !isSst
    ? null
    : !date
      ? "Indiquez la date d'obtention du certificat SST."
      : date > today
        ? "La date d'obtention ne peut pas être dans le futur."
        : sstNeedsProof && !ssiap.hasProof
          ? "Indiquez si vous avez suivi un MAC SST."
          : sstProof && !ssiap.proofDate
            ? "Indiquez la date du MAC SST."
            : sstProof && ssiap.proofDate > today
              ? "La date du MAC SST ne peut pas être dans le futur."
              : sstProof && ssiap.proofDate < date
                ? "Le MAC SST ne peut pas être antérieur au certificat."
                : sstProof && !ssiap.proofFile
                  ? "Ajoutez l'attestation du MAC SST."
                  : null;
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
    : ssiapMissing || sstMissing || hoboMissing
      ? ssiapMissing || sstMissing || hoboMissing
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
    const duplicate = isSsiap
      ? isDuplicateRenewable(docs, category, type, ssiapEnd)
      : isSst
        ? isDuplicateRenewable(docs, category, type, sstEnd)
        : isDuplicateProDoc(docs, category, type, date);
    if (duplicate) {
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
        date: isSsiap || isSst || isHobo ? null : date || null,
        ssiap: isSsiap
          ? {
              obtainedAt: date,
              renewal: ssiapProof ? { type: ssiap.proofType, date: ssiap.proofDate, file: ssiap.proofFile } : null,
              hours: ssiapPhase(ssiapEnd) === "soon" ? ssiap.hours : null,
            }
          : null,
        sst: isSst
          ? { obtainedAt: date, mac: sstProof ? { date: ssiap.proofDate, file: ssiap.proofFile } : null }
          : null,
        hobo: isHobo ? { trainingDate: date, employerFile } : null,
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
          {(isSsiap || isSst || isHobo) && (
            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label htmlFor="ssiap-obtained">
                {isHobo
                  ? "Date de fin de formation"
                  : isSst
                    ? "Date d'obtention du certificat"
                    : "Date d'obtention du diplôme"}
              </Label>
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
          {type?.validity_years && !isSsiap && !isSst && !isHobo ? (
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
          {category === "cnaps" &&
            date &&
            (() => {
              // Carte expirée ou à renouveler sous 3 mois : signalé dès la saisie
              const advice = cnapsAdvice(date);
              return advice ? (
                <p className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", ADVICE_CLASS[advice.tone])}>
                  <span className="font-medium">{advice.label}.</span> {advice.detail}
                  {advice.tone === "danger" && " Vous pouvez tout de même l'enregistrer."}
                </p>
              ) : (
                <p className="text-muted-foreground text-xs">Valable jusqu&apos;au {longDate(new Date(date))}.</p>
              );
            })()}
          <FilePicker
            label={
              category === "diploma"
                ? "Diplôme"
                : isSst
                  ? "Certificat SST"
                  : isHobo
                    ? "Attestation ou avis après formation"
                    : "Document"
            }
            file={file}
            onChange={setFile}
            pdf
          />
          {isSsiap && date && date <= today && <SsiapFields obtainedAt={date} value={ssiap} onChange={setSsiap} />}
          {isSst && date && date <= today && <SstFields obtainedAt={date} value={ssiap} onChange={setSsiap} />}
          {isHobo && (
            <>
              <FilePicker
                label="Titre d'habilitation délivré par un employeur (facultatif)"
                file={employerFile}
                onChange={setEmployerFile}
                pdf
              />
              {hoboRecycle && date <= today && (
                <p className="text-muted-foreground text-sm">
                  Recyclage conseillé le <span className="font-medium text-foreground">{dmy(hoboRecycle)}</span> (date
                  de formation + 3 ans).
                </p>
              )}
              <p className="rounded-2xl bg-muted/60 px-4 py-3 text-muted-foreground text-xs leading-relaxed">
                La formation H0B0 ne vaut pas habilitation : {HOBO_EMPLOYER_NOTE.charAt(0).toLowerCase()}
                {HOBO_EMPLOYER_NOTE.slice(1)}. Les entreprises verront cette mention sur votre profil.
              </p>
            </>
          )}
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

/**
 * Renouveler un SST déjà au dossier : le certificat reste affiché tel quel, on
 * ajoute en dessous le dernier MAC SST (date + attestation) — et la date
 * d'obtention si l'ancien envoi n'en a pas. RPC renew_my_sst.
 */
export function SstRenewDialog({ open, onOpenChange, candidateId, doc, onDone }) {
  const [issuedAt, setIssuedAt] = useState("");
  const [macDate, setMacDate] = useState("");
  const [macFile, setMacFile] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIssuedAt("");
    setMacDate("");
    setMacFile(null);
  }, [open]);

  if (!doc) return null;
  const today = new Date().toISOString().slice(0, 10);
  const obtained = doc.issued_at || issuedAt;
  // Ancien envoi sans date : le MAC n'est demandé que si le certificat a plus de 2 ans
  const macRequired = !!doc.issued_at || sstNeedsMac(obtained);
  const latestMac = doc.renewal_date && (!macDate || doc.renewal_date > macDate) ? doc.renewal_date : macDate;
  const expiry = obtained ? sstExpiry(obtained, latestMac || null) : null;
  const advice = expiry ? sstAdvice(expiry) : null;
  const hasMac = !!macDate || !!macFile;

  const missing = !obtained
    ? "Indiquez la date d'obtention du certificat."
    : obtained > today
      ? "La date d'obtention ne peut pas être dans le futur."
      : macRequired && !macDate
        ? "Indiquez la date du MAC SST."
        : hasMac && !macDate
          ? "Indiquez la date du MAC SST."
          : macDate && macDate > today
            ? "La date du MAC SST ne peut pas être dans le futur."
            : macDate && macDate < obtained
              ? "Le MAC SST ne peut pas être antérieur au certificat."
              : macDate && doc.renewal_date && macDate <= doc.renewal_date
                ? "Ce MAC SST n'est pas plus récent que celui déjà enregistré."
                : hasMac && !macFile
                  ? "Ajoutez l'attestation du MAC SST."
                  : null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (missing) return toast.error(missing);
    setBusy(true);
    try {
      await renewMySst({
        candidateId,
        doc,
        issuedAt: doc.issued_at ? null : issuedAt,
        mac: macDate ? { date: macDate, file: macFile } : null,
      });
      logActivity(candidateId, "submit_prodoc", { category: "certification", type: "SST", renewal: !!macDate });
      toast.success(macDate ? "MAC SST envoyé." : "Certificat complété.", {
        description: "Notre équipe le vérifie.",
      });
      onOpenChange(false);
      onDone();
    } catch (err) {
      console.error("[candidat] renouvellement SST :", err);
      toast.error(err?.code === "P0001" ? err.message : "L'envoi n'a pas abouti. Réessayez.", {
        description: err?.code === "P0001" ? undefined : err?.message,
      });
    } finally {
      setBusy(false);
    }
  }

  const facts = [
    doc.issued_at && ["Obtenu le", longDate(new Date(doc.issued_at))],
    doc.renewal_date && ["Dernier MAC SST", longDate(new Date(doc.renewal_date))],
    doc.expires_at && [
      new Date(doc.expires_at) < new Date() ? "Expiré le" : "Expire le",
      longDate(new Date(doc.expires_at)),
    ],
  ].filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{doc.issued_at ? "Renouveler mon SST" : "Compléter mon SST"}</DialogTitle>
          <DialogDescription>
            Votre certificat reste le même : ajoutez votre dernier MAC SST pour prolonger sa validité de 2 ans.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <section aria-label="Certificat SST" className="flex flex-col gap-3 rounded-2xl border border-border/60 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-sm">SST · Sauveteur Secouriste du Travail</p>
                <p className="text-muted-foreground text-xs">Certificat déjà dans votre dossier</p>
              </div>
              {doc.document_url && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-full"
                  onClick={() => openStorageFile(doc.document_url, "Certificat SST")}
                >
                  <FileText className="mr-1 size-3.5" aria-hidden="true" />
                  Voir
                </Button>
              )}
            </div>
            {facts.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className={cn("text-right", label === "Expiré le" && "font-medium text-destructive")}>
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {!doc.issued_at && (
              <div className="flex flex-col gap-1.5 sm:max-w-xs">
                <Label htmlFor="sst-renew-issued">Date d&apos;obtention du certificat</Label>
                <Input
                  id="sst-renew-issued"
                  type="date"
                  max={today}
                  value={issuedAt}
                  onChange={(e) => setIssuedAt(e.target.value)}
                />
              </div>
            )}
          </section>

          <fieldset className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-4">
            <legend className="sr-only">MAC SST</legend>
            <div className="flex flex-col gap-1">
              <p className="font-medium text-sm">
                Ajouter le MAC SST{" "}
                {!macRequired && <span className="font-normal text-muted-foreground">(facultatif)</span>}
              </p>
              <p className="text-muted-foreground text-xs">
                Maintien et actualisation des compétences, à suivre tous les 2 ans. Il permet aussi de retrouver un SST
                expiré.
              </p>
            </div>
            <div className="flex flex-col gap-1.5 sm:max-w-xs">
              <Label htmlFor="sst-renew-mac">Date du MAC SST</Label>
              <Input
                id="sst-renew-mac"
                type="date"
                min={obtained || undefined}
                max={today}
                value={macDate}
                onChange={(e) => setMacDate(e.target.value)}
              />
            </div>
            <FilePicker label="Attestation MAC SST" file={macFile} onChange={setMacFile} pdf />
          </fieldset>

          {expiry && (
            <div className="flex flex-col gap-3">
              <p className={cn("text-sm", advice?.tone === "danger" ? "text-destructive" : "text-muted-foreground")}>
                {advice?.tone === "danger" ? "Échéance dépassée depuis le " : "Nouvelle échéance : "}
                <span className="font-medium">{longDate(expiry)}</span> (document le plus récent + 2 ans).
              </p>
              {advice && (
                <p className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", ADVICE_CLASS[advice.tone])}>
                  <span className="font-medium">{advice.label}.</span> {advice.detail}
                </p>
              )}
            </div>
          )}
          {missing && <p className="text-muted-foreground text-sm">{missing}</p>}
          <SubmitButton busy={busy} disabled={!!missing}>
            Envoyer pour vérification
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
