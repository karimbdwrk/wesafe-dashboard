"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import Link from "next/link";

import {
  AlertCircle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  Loader2,
  Paperclip,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Meter, PageHeader, PageSkeleton, StatusBanner, StatusPill } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ACCEPTED_FILE_TYPES,
  CENTER_DOCUMENTS,
  centerBanner,
  fetchMyCenter,
  getCurrentCenterDocument,
  submitCenterDocument,
  validateDocumentInput,
} from "@/lib/training/center";
import { errorMessage, formatDate } from "@/lib/training/training";

import { ViewDocumentButton } from "../../formation/_components/training-ui";
import { CENTER_DOC_STATUS, centerDocStatus, DocChecklist } from "../_components/center-docs-ui";

/** Taille lisible d'un fichier (« 1,2 Mo »). */
function fileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

/** Texte d'état d'un document, selon son statut. */
function statusText(doc) {
  if (!doc) return null;
  switch (doc.status) {
    case "pending":
      return `Envoyé le ${formatDate(doc.created_at)}, en cours de vérification.`;
    case "verified":
      return doc.expires_at ? `Valable jusqu'au ${formatDate(doc.expires_at)}.` : null;
    case "rejected":
      return `Refusé${doc.rejection_reason ? ` : ${doc.rejection_reason}` : "."} Envoyez une nouvelle version.`;
    case "expired":
      return "Expiré : vos formations ne sont plus visibles tant qu'il n'est pas renouvelé.";
    default:
      return "";
  }
}

/** Message d'erreur sous un champ, dans le style du site. */
function FieldError({ id, children }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-destructive text-sm">
      <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Formulaire d'envoi d'un document (fichier + dates selon le type). */
function UploadForm({ def, center, current, onDone, onCancel }) {
  const [file, setFile] = useState(null);
  const [issuedAt, setIssuedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const inputRef = useRef(null);

  const error = validateDocumentInput(def, { file, issuedAt, expiresAt });
  // Erreurs par champ, chacune sous son champ (pas de bulle du navigateur) :
  // les dates sont vérifiées avec un fichier fictif valide, le fichier avec des dates valides
  const dateError = validateDocumentInput(def, { file: { type: "application/pdf", size: 1 }, issuedAt, expiresAt });
  const errors = {
    file: file ? validateDocumentInput({}, { file }) : "Choisissez un fichier.",
    issued: /émission|moins de/.test(dateError) ? dateError : "",
    expires: /fin de validité/.test(dateError) ? dateError : "",
  };
  // Une date saisie est vérifiée tout de suite ; un champ vide, à l'envoi
  const filled = { file, issued: issuedAt, expires: expiresAt };
  const showError = (field) => Boolean(errors[field] && (touched || filled[field]));
  const today = new Date().toISOString().slice(0, 10);

  async function handleSubmit(e) {
    e.preventDefault();
    setTouched(true);
    if (error || submitting) return;
    setSubmitting(true);
    try {
      await submitCenterDocument({ center, def, file, issuedAt, expiresAt, replacing: current });
      toast.success("Document envoyé", { description: "Il sera vérifié par notre équipe." });
      onDone();
    } catch (err) {
      console.error("Envoi du document :", err);
      toast.error(errorMessage(err, "L'envoi a échoué. Réessayez."));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 rounded-2xl bg-muted/50 p-4">
      <input
        ref={inputRef}
        id={`file-${def.code}`}
        type="file"
        accept={ACCEPTED_FILE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card p-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Paperclip className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-sm">{file.name}</p>
            <p className="text-muted-foreground text-xs">{fileSize(file.size)}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 rounded-full"
            onClick={() => setFile(null)}
            aria-label="Retirer le fichier"
            disabled={submitting}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`flex items-center gap-3 rounded-xl border-2 border-dashed bg-card/60 p-3 text-left ${showError("file") ? "border-destructive/60" : "border-border/70"} outline-none transition-[background-color,transform] duration-150 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] active:duration-0`}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileUp className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-sm">Choisir le fichier</span>
            <span className="block text-muted-foreground text-xs">PDF, JPG, PNG ou WebP, 10 Mo maximum</span>
          </span>
        </button>
      )}
      {showError("file") && <FieldError>{errors.file}</FieldError>}
      {(def.needsIssuedAt || def.needsExpiresAt) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {def.needsIssuedAt && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`issued-${def.code}`}>Date d&apos;émission</Label>
              <Input
                id={`issued-${def.code}`}
                type="date"
                max={today}
                value={issuedAt}
                onChange={(e) => setIssuedAt(e.target.value)}
                aria-invalid={showError("issued") || undefined}
                aria-describedby={showError("issued") ? `issued-${def.code}-error` : undefined}
              />
              {showError("issued") && <FieldError id={`issued-${def.code}-error`}>{errors.issued}</FieldError>}
            </div>
          )}
          {def.needsExpiresAt && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`expires-${def.code}`}>Valable jusqu&apos;au</Label>
              <Input
                id={`expires-${def.code}`}
                type="date"
                min={today}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                aria-invalid={showError("expires") || undefined}
                aria-describedby={showError("expires") ? `expires-${def.code}-error` : undefined}
              />
              {showError("expires") && <FieldError id={`expires-${def.code}-error`}>{errors.expires}</FieldError>}
            </div>
          )}
        </div>
      )}
      {current?.status === "pending" && (
        <p className="text-muted-foreground text-xs">Le document en attente sera remplacé par celui-ci.</p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" className="rounded-full" onClick={onCancel} disabled={submitting}>
            Annuler
          </Button>
        )}
        <Button type="submit" className="rounded-full" disabled={submitting}>
          {submitting ? (
            <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="mr-1.5 size-4" aria-hidden="true" />
          )}
          Envoyer
        </Button>
      </div>
    </form>
  );
}

const STATUS_ICON = {
  verified: { icon: CheckCircle2, className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  pending: { icon: Clock, className: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  rejected: { icon: AlertCircle, className: "bg-red-500/10 text-red-600 dark:text-red-400" },
  expired: { icon: AlertCircle, className: "bg-red-500/10 text-red-600 dark:text-red-400" },
  missing: { icon: FileText, className: "bg-muted text-muted-foreground" },
};

/** Un document légal, dans sa carte : état, consultation, envoi ou renouvellement. */
function DocumentCard({ def, center, documents, onChange }) {
  const current = getCurrentCenterDocument(documents, def.code);
  const [editing, setEditing] = useState(false);
  // Formulaire ouvert d'office quand il faut agir
  const needsUpload = !current || current.status === "rejected" || current.status === "expired";
  const showForm = needsUpload || editing;
  const status = current?.status ?? "missing";
  const { icon: Icon, className: iconClass } = STATUS_ICON[status] ?? STATUS_ICON.missing;
  const text = statusText(current);
  const alert = status === "rejected" || status === "expired";

  return (
    <section
      id={def.code}
      className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
            aria-hidden="true"
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="font-semibold tracking-[-0.01em]">{def.label}</h2>
              <StatusPill map={CENTER_DOC_STATUS} status={status} />
            </div>
            <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{def.description}</p>
          </div>
        </div>
        {current && !showForm && (
          <div className="flex shrink-0 gap-2 sm:pt-0.5">
            <ViewDocumentButton filePath={current.file_path} title={def.label} />
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setEditing(true)}>
              {current.status === "pending" ? "Remplacer" : "Renouveler"}
            </Button>
          </div>
        )}
      </div>

      {text && (
        <p
          className={
            alert
              ? "rounded-xl bg-red-500/8 p-3 text-red-700 text-sm dark:text-red-300"
              : "flex items-center gap-1.5 text-muted-foreground text-sm"
          }
        >
          {!alert && status === "verified" && (
            <BadgeCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          )}
          {!alert && status === "pending" && (
            <Clock className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          )}
          <span>{text}</span>
        </p>
      )}

      {showForm && (
        <UploadForm
          def={def}
          center={center}
          current={current}
          onDone={() => {
            setEditing(false);
            onChange();
          }}
          onCancel={editing ? () => setEditing(false) : null}
        />
      )}
    </section>
  );
}

/** Rappels sur la vérification (à côté des documents sur grand écran, dessous sur mobile). */
function Tips({ className }) {
  return (
    <section className={`rounded-2xl bg-muted/50 p-4 text-sm ${className}`}>
      <h2 className="font-semibold">Bon à savoir</h2>
      <ul className="mt-2 flex flex-col gap-2 text-muted-foreground leading-relaxed">
        <li>
          <span className="font-medium text-foreground">Vérification :</span> généralement sous 24 à 48 h. Vous êtes
          notifié à chaque décision.
        </li>
        <li>
          <span className="font-medium text-foreground">Renouvellement :</span> un document expiré masque vos formations
          jusqu&apos;à l&apos;envoi d&apos;une nouvelle version.
        </li>
        <li>
          <span className="font-medium text-foreground">Remplacement :</span> un document en attente peut être remplacé
          tant qu&apos;il n&apos;est pas vérifié.
        </li>
      </ul>
    </section>
  );
}

/** Documents légaux du centre (NDA, K-BIS, URSSAF, RC PRO). */
export default function CenterDocumentsPage() {
  const [center, setCenter] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const data = await fetchMyCenter();
    setCenter(data.center);
    setDocuments(data.documents);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageSkeleton />;

  const total = CENTER_DOCUMENTS.length;
  const validated = CENTER_DOCUMENTS.filter((def) => centerDocStatus(documents, def.code) === "verified").length;
  const complete = validated === total;
  const banner = centerBanner(center, documents);
  // Prochaine échéance connue (RC PRO) parmi les documents validés
  const nextExpiry = CENTER_DOCUMENTS.map((def) => getCurrentCenterDocument(documents, def.code))
    .filter((d) => d?.status === "verified" && d.expires_at)
    .sort((a, b) => a.expires_at.localeCompare(b.expires_at))[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Documents légaux"
        description="Vérifiés une seule fois par notre équipe, pour l'ensemble de vos formations."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/dashboard/centre/profil">Mon centre</Link>
          </Button>
        }
      />

      {banner && banner.tone !== "success" && <StatusBanner banner={banner} />}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {CENTER_DOCUMENTS.map((def) => (
            <DocumentCard key={def.code} def={def} center={center} documents={documents} onChange={load} />
          ))}
          <Tips className="lg:hidden" />
        </div>

        <aside className="order-first flex flex-col gap-4 lg:sticky lg:top-24 lg:order-none">
          <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-semibold tracking-[-0.01em]">{complete ? "Dossier complet" : "Votre dossier"}</h2>
                <p className="text-muted-foreground text-sm">
                  {validated} document{validated > 1 ? "s" : ""} validé{validated > 1 ? "s" : ""} sur {total}
                </p>
              </div>
              <span
                className={`font-semibold text-[1.75rem] tabular-nums leading-none tracking-[-0.02em] ${
                  complete ? "text-emerald-600 dark:text-emerald-400" : "text-primary"
                }`}
              >
                {Math.round((validated / total) * 100)} %
              </span>
            </div>
            <Meter value={validated} max={total} label="Documents validés" goal />
            <DocChecklist documents={documents} hrefFor={(code) => `#${code}`} />
            {nextExpiry && (
              <p className="flex items-center gap-1.5 border-border/60 border-t pt-3 text-muted-foreground text-xs">
                <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                Prochaine échéance : {CENTER_DOCUMENTS.find((d) => d.code === nextExpiry.type)?.shortLabel},{" "}
                {formatDate(nextExpiry.expires_at)}
              </p>
            )}
          </section>
          <Tips className="hidden lg:block" />
        </aside>
      </div>
    </div>
  );
}
