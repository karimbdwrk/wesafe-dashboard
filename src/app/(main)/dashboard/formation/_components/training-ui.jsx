"use client";

import { useEffect, useState } from "react";

import { Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  documentLabel,
  errorMessage,
  formatDate,
  isPast,
  openTrainingDocument,
  removeTrainerRole,
} from "@/lib/training/training";

/** Badge de statut à partir d'une table { statut: { label, className } }. */
export function StatusBadge({ map, status }) {
  const entry = map[status] ?? { label: status, className: "" };
  return (
    <Badge variant="outline" className={`border-transparent ${entry.className}`}>
      {entry.label}
    </Badge>
  );
}

/** Bouton « Voir » d'un justificatif : aperçu sur la page (URL signée). */
export function ViewDocumentButton({ filePath, title, size = "sm" }) {
  if (!filePath) return null;
  return (
    <Button variant="outline" size={size} onClick={() => openTrainingDocument(filePath, title)}>
      <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
      Voir
    </Button>
  );
}

/** Ligne de métadonnées d'un document : n°, émis le, expire le. */
export function DocumentMeta({ number, issuedAt, expiresAt, submittedAt }) {
  const parts = [];
  if (number) parts.push(`N° ${number}`);
  if (issuedAt) parts.push(`Émis le ${formatDate(issuedAt)}`);
  if (submittedAt) parts.push(`Déposé le ${formatDate(submittedAt)}`);
  return (
    <p className="text-muted-foreground text-xs">
      {parts.join(" · ")}
      {expiresAt && (
        <>
          {parts.length > 0 && " · "}
          <span className={isPast(expiresAt) ? "font-medium text-red-600 dark:text-red-400" : ""}>
            {isPast(expiresAt) ? "Expiré le" : "Expire le"} {formatDate(expiresAt)}
          </span>
        </>
      )}
    </p>
  );
}

/** Liste compacte de documents (fiche centre / formateur). */
export function DocumentList({ documents, statusMap, categoryLabels = {} }) {
  if (!documents?.length) return <p className="text-muted-foreground text-sm">Aucun document déposé.</p>;
  return (
    <ul className="flex flex-col divide-y rounded-lg border">
      {documents.map((doc) => (
        <li key={doc.id} className="flex items-start justify-between gap-3 p-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-medium text-sm">{documentLabel(doc.type ?? doc.doc_type)}</p>
            {doc.category_code && (
              <p className="text-muted-foreground text-xs">{categoryLabels[doc.category_code] ?? doc.category_code}</p>
            )}
            <DocumentMeta
              number={doc.number}
              issuedAt={doc.issued_at}
              expiresAt={doc.expires_at}
              submittedAt={doc.created_at}
            />
            {doc.status === "rejected" && doc.rejection_reason && (
              <p className="text-red-600 text-xs dark:text-red-400">Motif : {doc.rejection_reason}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <StatusBadge map={statusMap} status={doc.status} />
            <ViewDocumentButton filePath={doc.file_path} title={documentLabel(doc.type ?? doc.doc_type)} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Saisie du motif d'un refus / d'une suspension. Le motif est envoyé à
 * l'intéressé (notification + email, déclenchés en base).
 */
export function ReasonDialog({ open, onOpenChange, title, description, confirmLabel = "Refuser", onConfirm }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  async function submit(event) {
    event.preventDefault();
    if (!reason.trim()) return;
    setSaving(true);
    const ok = await onConfirm(reason.trim());
    setSaving(false);
    if (ok !== false) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="reason">Motif (envoyé à l&apos;intéressé)</Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex. : document illisible, attestation de plus de 6 mois…"
              rows={4}
              required
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>
              {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Retire le statut de formateur (compte créé par erreur) : le candidat reste
 * candidat. Irréversible, d'où la confirmation qui détaille ce qui est effacé.
 */
export function RemoveTrainerDialog({ open, onOpenChange, trainerId, name, onRemoved }) {
  const [saving, setSaving] = useState(false);

  async function confirm() {
    setSaving(true);
    const { error } = await removeTrainerRole(trainerId);
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error, "Impossible de retirer le statut de formateur."));
      return;
    }
    toast.success(`${name || "Ce compte"} n'est plus formateur.`);
    onOpenChange(false);
    onRemoved?.();
  }

  return (
    <AlertDialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Retirer le statut de formateur ?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2 text-muted-foreground text-sm">
              <p>
                {name || "Ce compte"} redeviendra uniquement candidat. Son profil, ses candidatures et ses documents de
                candidat sont conservés.
              </p>
              <p>Seront supprimés définitivement :</p>
              <ul className="list-disc pl-5">
                <li>ses justificatifs et spécialités de formateur ;</li>
                <li>ses rattachements aux centres de formation ;</li>
                <li>ses affectations aux formations.</li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Annuler</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={saving}>
            {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
            Retirer le statut
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
