"use client";

import { useEffect, useState } from "react";

import { FileText } from "lucide-react";
import { toast } from "sonner";

import {
  DecisionPicker,
  DocumentPreview,
  documentDecisions,
  expiryFact,
  FactList,
  fileKind,
  frDate,
  ReasonField,
  ReviewContent,
  ReviewNote,
} from "@/app/(main)/dashboard/users/_components/review-dialog";
import { Dialog } from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase/supabaseClient";
import { errorMessage, TRAINING_DOCUMENTS_BUCKET } from "@/lib/training/training";

/*
 * Justificatifs de la formation (documents légaux des centres, pièces des
 * formateurs) dans la même modale que les documents des candidats et des
 * entreprises (ReviewContent) : document en grand, informations, décision en
 * contrôle segmenté, motif, puis Annuler / Enregistrer.
 * Les RPC n'acceptent une décision que sur un document en attente : un
 * document déjà examiné s'ouvre en lecture seule.
 */

/** URL signée (5 min) d'un fichier du bucket privé training-documents, chargée à l'ouverture. */
export function useTrainingFileUrl(filePath, open) {
  const [state, setState] = useState({ url: "", loading: false });
  useEffect(() => {
    if (!open || !filePath) {
      setState({ url: "", loading: false });
      return;
    }
    let alive = true;
    setState({ url: "", loading: true });
    supabase.storage
      .from(TRAINING_DOCUMENTS_BUCKET)
      .createSignedUrl(filePath, 300)
      .then(({ data }) => alive && setState({ url: data?.signedUrl ?? "", loading: false }));
    return () => {
      alive = false;
    };
  }, [filePath, open]);
  return state;
}

/** Accord des décisions d'après le libellé (« Attestation … » → « Validée »). */
export const isFeminineLabel = (label) => /^(attestation|carte|déclaration|pièce)/i.test(label ?? "");

const RPC = {
  center: { name: "admin_review_center_document", module: "centers", who: "le centre" },
  trainer: { name: "admin_review_trainer_document", module: "trainers", who: "le formateur" },
};

/**
 * @param kind      "center" | "trainer"
 * @param title     libellé du document
 * @param subtitle  propriétaire · précision (catégorie, description)
 * @param feminine  accord des décisions (« Validée » pour une attestation…)
 */
export function TrainingDocumentDialog({ kind, doc, title, subtitle, feminine, open, onOpenChange, onDone }) {
  const rpc = RPC[kind];
  const pending = doc.status === "pending";
  const [status, setStatus] = useState(doc.status);
  const [reason, setReason] = useState("");
  const { url, loading } = useTrainingFileUrl(doc.file_path, open);

  useEffect(() => {
    if (open) {
      setStatus(doc.status);
      setReason("");
    }
  }, [open, doc.status]);

  async function save() {
    const approve = status === "verified";
    const { error } = await supabase.rpc(rpc.name, {
      p_document: doc.id,
      p_approve: approve,
      p_reason: approve ? null : reason.trim(),
    });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(approve ? `Document validé, ${rpc.who} est prévenu.` : `Document refusé, ${rpc.who} est prévenu.`);
    onOpenChange(false);
    onDone?.();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ReviewContent
        icon={FileText}
        title={title}
        subtitle={subtitle}
        module={rpc.module}
        onSave={pending ? save : undefined}
        canSave={status === "verified" || (status === "rejected" && !!reason.trim())}
      >
        <DocumentPreview url={url} kind={fileKind(doc.file_path)} loading={loading} caption={title} />
        <FactList
          items={[
            { label: "Envoyé le", value: frDate(doc.created_at) },
            doc.number ? { label: "Numéro", value: doc.number } : null,
            doc.issued_at ? { label: "Délivré le", value: frDate(doc.issued_at) } : null,
            expiryFact(doc.expires_at, "Valable jusqu'au"),
          ]}
        />
        {pending ? (
          <>
            <DecisionPicker
              value={status}
              onChange={setStatus}
              options={documentDecisions({ feminine })}
              current={doc.status}
            />
            {status === "rejected" && (
              <ReasonField
                label="Motif du refus"
                value={reason}
                onChange={setReason}
                placeholder={`Ce que ${rpc.who} doit corriger…`}
                required
              />
            )}
          </>
        ) : (
          <ReviewNote tone={doc.status === "verified" ? "success" : "warning"}>
            {doc.status === "verified"
              ? "Document validé."
              : `Document ${doc.status === "expired" ? "expiré" : "refusé"}${
                  doc.rejection_reason ? ` : ${doc.rejection_reason}` : "."
                }`}{" "}
            Une nouvelle version envoyée par {rpc.who} apparaîtra ici pour vérification.
          </ReviewNote>
        )}
      </ReviewContent>
    </Dialog>
  );
}
