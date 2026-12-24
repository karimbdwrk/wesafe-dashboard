"use client";

import { useCallback, useEffect, useState } from "react";

import { AlertCircle, CheckCircle2, Clock, FileUp, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { ListGroup, Meter, PageHeader, PageSkeleton, StatusPill } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ACCEPTED_FILE_TYPES,
  CENTER_DOCUMENTS,
  fetchMyCenter,
  getCurrentCenterDocument,
  submitCenterDocument,
  validateDocumentInput,
} from "@/lib/training/center";
import { DOCUMENT_STATUS, errorMessage, formatDate } from "@/lib/training/training";

import { ViewDocumentButton } from "../../formation/_components/training-ui";

const MISSING = { missing: { label: "À envoyer", className: "bg-primary/10 text-primary" } };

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

/** Formulaire d'envoi d'un document (fichier + dates selon le type). */
function UploadForm({ def, center, current, onDone, onCancel }) {
  const [file, setFile] = useState(null);
  const [issuedAt, setIssuedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);

  const error = validateDocumentInput(def, { file, issuedAt, expiresAt });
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-xl bg-muted/50 p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`file-${def.code}`}>Fichier (PDF, JPG, PNG ou WebP, 10 Mo max)</Label>
        <Input
          id={`file-${def.code}`}
          type="file"
          accept={ACCEPTED_FILE_TYPES.join(",")}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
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
              />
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
              />
            </div>
          )}
        </div>
      )}
      {touched && error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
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
  rejected: { icon: AlertCircle, className: "bg-destructive/10 text-destructive" },
  expired: { icon: AlertCircle, className: "bg-destructive/10 text-destructive" },
  missing: { icon: FileUp, className: "bg-primary/10 text-primary" },
};

/** Un document légal : état, consultation, envoi ou renouvellement. */
function DocumentRow({ def, center, documents, onChange }) {
  const current = getCurrentCenterDocument(documents, def.code);
  const [editing, setEditing] = useState(false);
  // Formulaire ouvert d'office quand il faut agir
  const needsUpload = !current || current.status === "rejected" || current.status === "expired";
  const showForm = needsUpload || editing;
  const status = current?.status ?? "missing";
  const { icon: Icon, className: iconClass } = STATUS_ICON[status] ?? STATUS_ICON.missing;
  const text = statusText(current);

  return (
    <li id={def.code} className="flex scroll-mt-20 flex-col gap-4 px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3.5">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full ${iconClass}`}
          aria-hidden="true"
        >
          <Icon className="size-[1.125rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="font-medium text-[0.9375rem] tracking-[-0.005em]">{def.label}</h2>
            <StatusPill map={{ ...DOCUMENT_STATUS, ...MISSING }} status={status} />
          </div>
          <p className="text-muted-foreground text-sm">{def.description}</p>
          {text && (
            <p
              className={`mt-1 text-sm ${current?.status === "rejected" || current?.status === "expired" ? "text-destructive" : ""}`}
            >
              {text}
            </p>
          )}
        </div>
        {current && !showForm && (
          <div className="flex shrink-0 gap-2">
            <ViewDocumentButton filePath={current.file_path} title={def.label} />
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setEditing(true)}>
              {current.status === "pending" ? "Remplacer" : "Renouveler"}
            </Button>
          </div>
        )}
      </div>

      {showForm && (
        <div className="sm:pl-[3.375rem]">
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
        </div>
      )}
    </li>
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

  const validated = CENTER_DOCUMENTS.filter(
    (def) => getCurrentCenterDocument(documents, def.code)?.status === "verified",
  ).length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Documents légaux"
        description="Vérifiés une seule fois par notre équipe pour l'ensemble de vos formations. Pensez à renouveler ceux qui expirent : vos formations sont masquées tant qu'un document est expiré."
        actions={
          <div className="flex w-44 flex-col gap-1.5">
            <span className="text-muted-foreground text-xs tabular-nums">
              {validated}/{CENTER_DOCUMENTS.length} documents validés
            </span>
            <Meter goal value={validated} max={CENTER_DOCUMENTS.length} label="Documents validés" />
          </div>
        }
      />
      <ListGroup>
        {CENTER_DOCUMENTS.map((def) => (
          <DocumentRow key={def.code} def={def} center={center} documents={documents} onChange={load} />
        ))}
      </ListGroup>
    </div>
  );
}
