"use client";

import { useEffect, useMemo, useState } from "react";

import { Check } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { specialtyOptions, submitTrainerDocument, TRAINER_DOC_TYPES, trainerDocError } from "@/lib/candidate/trainer";
import { TRAINING_FAMILIES, trainerRequirements } from "@/lib/training/catalog";
import { documentLabel } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import { FilePicker } from "../../documents/_components/document-dialogs";

/*
 * Fenêtres de l'espace formateur : choix d'une spécialité (miroir de
 * wesafe-app/app/trainercategorypicker.jsx — rien n'est enregistré avant le
 * premier justificatif) et envoi d'un justificatif (app/trainerdocument.jsx).
 */

export function SpecialtyPickerDialog({ open, onOpenChange, categories, groups, added, onPick }) {
  const options = useMemo(() => specialtyOptions(categories, groups), [categories, groups]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ajouter une spécialité</DialogTitle>
          <DialogDescription>
            Choisissez une formation que vous dispensez. Nous vous indiquerons les justificatifs à envoyer pour la faire
            vérifier.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {TRAINING_FAMILIES.map((family) => {
            const items = options.filter((o) => o.family === family.code);
            if (!items.length) return null;
            return (
              <section key={family.code} className="flex flex-col gap-2">
                <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">{family.label}</h3>
                <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
                  {items.map((o) => {
                    const isAdded = added.has(o.code);
                    return (
                      <li key={o.code}>
                        <button
                          type="button"
                          disabled={isAdded}
                          onClick={() => onPick(o)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors",
                            isAdded ? "cursor-default text-muted-foreground" : "hover:bg-muted/50 active:bg-muted",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block font-medium">{o.label}</span>
                            <span className="block truncate text-muted-foreground text-xs">
                              {trainerRequirements(o.category).map(documentLabel).join(" · ")}
                            </span>
                          </span>
                          {isAdded && (
                            <span className="flex shrink-0 items-center gap-1 text-xs">
                              <Check className="size-3.5" aria-hidden="true" />
                              Ajoutée
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Envoi d'un justificatif. `target` : { type, specialty (code de tête ou null), specialtyLabel, current }.
 */
export function TrainerDocDialog({ target, trainer, name, onClose, onDone }) {
  const def = target ? TRAINER_DOC_TYPES[target.type] : null;
  const [file, setFile] = useState(null);
  const [number, setNumber] = useState("");
  const [issuedAt, setIssuedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!target) return;
    setFile(null);
    setNumber("");
    setIssuedAt("");
    setExpiresAt("");
    setError("");
  }, [target]);

  if (!def) return null;

  const replacingPending = target.current?.status === "pending";

  async function submit(e) {
    e.preventDefault();
    const err = trainerDocError(target.type, { file, number, issuedAt, expiresAt });
    if (err) return setError(err);
    setBusy(true);
    setError("");
    try {
      await submitTrainerDocument({
        trainer,
        name,
        type: target.type,
        specialty: target.specialty,
        file,
        number,
        issuedAt,
        expiresAt,
      });
      toast.success("Document envoyé", { description: "Il sera vérifié par notre équipe." });
      onDone();
    } catch (e) {
      console.error("[formateur] envoi du justificatif :", e);
      setError("L'envoi a échoué. Vérifiez votre connexion puis réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{def.label}</DialogTitle>
            <DialogDescription>
              {def.description}
              {target.specialtyLabel && !def.shared ? ` Spécialité : ${target.specialtyLabel}.` : ""}
            </DialogDescription>
          </DialogHeader>

          {replacingPending && (
            <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-amber-800 text-sm dark:text-amber-300">
              Le document en attente de vérification sera remplacé par celui-ci.
            </p>
          )}

          <FilePicker label="Document" hint="Photo ou PDF, 10 Mo maximum." file={file} onChange={setFile} pdf />

          {def.needsNumber && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="trainer-doc-number">
                {def.numberDigits ? `${def.numberDigits} derniers chiffres de la carte` : "Numéro"}
              </Label>
              <Input
                id="trainer-doc-number"
                inputMode={def.numberDigits ? "numeric" : undefined}
                maxLength={def.numberDigits || 40}
                value={number}
                onChange={(e) => setNumber(def.numberDigits ? e.target.value.replace(/\D/g, "") : e.target.value)}
              />
            </div>
          )}
          {def.needsIssuedAt && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="trainer-doc-issued">Date d&apos;obtention</Label>
              <Input
                id="trainer-doc-issued"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={issuedAt}
                onChange={(e) => setIssuedAt(e.target.value)}
              />
            </div>
          )}
          {def.needsExpiresAt && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="trainer-doc-expires">Fin de validité</Label>
              <Input
                id="trainer-doc-expires"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Envoi…" : "Envoyer pour vérification"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
