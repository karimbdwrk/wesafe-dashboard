"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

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

import { StatusBadge, ViewDocumentButton } from "../../formation/_components/training-ui";
import { CenterPageSkeleton } from "../_components/center-ui";

const MISSING = { missing: { label: "À envoyer", className: "bg-primary/10 text-primary" } };

/** Texte d'état d'un document, selon son statut. */
function statusText(doc) {
  if (!doc) return "Pas encore envoyé.";
  switch (doc.status) {
    case "pending":
      return `Envoyé le ${formatDate(doc.created_at)}, en cours de vérification.`;
    case "verified":
      return doc.expires_at ? `Validé, valable jusqu'au ${formatDate(doc.expires_at)}.` : "Validé.";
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-lg border border-dashed p-4">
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
          <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
            Annuler
          </Button>
        )}
        <Button type="submit" disabled={submitting}>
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

/** Un document légal : état, consultation, envoi ou renouvellement. */
function DocumentCard({ def, center, documents, onChange }) {
  const current = getCurrentCenterDocument(documents, def.code);
  const [editing, setEditing] = useState(false);
  // Formulaire ouvert d'office quand il faut agir
  const needsUpload = !current || current.status === "rejected" || current.status === "expired";
  const showForm = needsUpload || editing;

  return (
    <section id={def.code} className="flex scroll-mt-20 flex-col gap-3 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{def.label}</h2>
          <p className="text-muted-foreground text-sm">{def.description}</p>
        </div>
        <StatusBadge map={{ ...DOCUMENT_STATUS, ...MISSING }} status={current?.status ?? "missing"} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${current?.status === "rejected" ? "text-destructive" : ""}`}>{statusText(current)}</p>
        {current && !showForm && (
          <div className="flex gap-2">
            <ViewDocumentButton filePath={current.file_path} />
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              {current.status === "pending" ? "Remplacer" : "Renouveler"}
            </Button>
          </div>
        )}
      </div>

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

  if (loading) return <CenterPageSkeleton />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-bold text-2xl tracking-tight">Documents légaux</h1>
        <p className="text-muted-foreground text-sm">
          Vérifiés une seule fois par notre équipe pour l&apos;ensemble de vos formations. Pensez à renouveler ceux qui
          expirent : vos formations sont masquées tant qu&apos;un document est expiré.
        </p>
      </div>
      {CENTER_DOCUMENTS.map((def) => (
        <DocumentCard key={def.code} def={def} center={center} documents={documents} onChange={load} />
      ))}
    </div>
  );
}
