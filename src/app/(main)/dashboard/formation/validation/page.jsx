"use client";

import { useCallback, useEffect, useState } from "react";

import { Building2, Check, ChevronDown, FileText, GraduationCap, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";
import { DOCUMENT_STATUS, errorMessage, fetchCategoryLabels, formatDate } from "@/lib/training/training";

import { DocumentList, DocumentMeta, ReasonDialog, ViewDocumentButton } from "../_components/training-ui";

const TABS = [
  { kind: "center_document", label: "Documents des centres", icon: FileText },
  { kind: "trainer_document", label: "Documents des formateurs", icon: FileText },
  { kind: "trainer_category", label: "Spécialités des formateurs", icon: GraduationCap },
  { kind: "center", label: "Centres à valider", icon: Building2 },
];

const EMPTY_TEXT = {
  center_document: "Aucun document de centre en attente.",
  trainer_document: "Aucun document de formateur en attente.",
  trainer_category: "Aucune spécialité en attente.",
  center: "Aucun centre prêt à être validé (il faut ses 4 documents validés).",
};

/** Rubrique des droits admin de chaque type d'élément (src/lib/admin-permissions.js). */
const KIND_MODULE = {
  center_document: "centers",
  center: "centers",
  trainer_document: "trainers",
  trainer_category: "trainers",
};

/** Clé unique d'un élément de la file (les spécialités n'ont pas d'id). */
const itemKey = (item) => `${item.kind}:${item.item_id ?? `${item.owner_id}:${item.category_code}`}`;

/** Appelle la RPC de décision correspondant au type d'élément. */
function decide(item, approve, reason = null) {
  switch (item.kind) {
    case "center_document":
      return supabase.rpc("admin_review_center_document", {
        p_document: item.item_id,
        p_approve: approve,
        p_reason: reason,
      });
    case "trainer_document":
      return supabase.rpc("admin_review_trainer_document", {
        p_document: item.item_id,
        p_approve: approve,
        p_reason: reason,
      });
    case "trainer_category":
      return supabase.rpc("admin_review_trainer_category", {
        p_trainer: item.owner_id,
        p_category: item.category_code,
        p_approve: approve,
        p_reason: reason,
      });
    case "center":
      return supabase.rpc("admin_set_center_status", {
        p_center: item.owner_id,
        p_status: approve ? "verified" : "rejected",
        p_reason: reason,
      });
    default:
      return Promise.resolve({ error: { message: "Type inconnu." } });
  }
}

const PROFILE_ID_STATUS = {
  verified: "validée",
  pending: "en attente de vérification",
  rejected: "refusée",
};

/**
 * Pièces d'un formateur pour une spécialité : pièces de la catégorie et pièces
 * communes (category_code NULL). La pièce d'identité est celle du profil
 * candidat (migration 20261222090000 de l'app).
 */
function SpecialtyDocuments({ trainerId, categoryCode, categoryLabels }) {
  const [documents, setDocuments] = useState(null);
  const [idStatus, setIdStatus] = useState(undefined);

  useEffect(() => {
    supabase
      .from("trainer_documents")
      .select(
        "id, doc_type, category_code, file_path, number, issued_at, expires_at, status, rejection_reason, created_at",
      )
      .eq("trainer_id", trainerId)
      .or(`category_code.eq.${categoryCode},category_code.is.null`)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) toast.error("Impossible de charger les pièces du formateur.");
        setDocuments(data ?? []);
      });
    supabase
      .from("profiles")
      .select("id_verification_status")
      .eq("id", trainerId)
      .maybeSingle()
      .then(({ data }) => setIdStatus(data?.id_verification_status ?? null));
  }, [trainerId, categoryCode]);

  if (!documents) {
    return <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />;
  }
  return (
    <div className="flex flex-col gap-2">
      {idStatus !== undefined && (
        <p className="text-muted-foreground text-sm">
          Pièce d&apos;identité du profil candidat : {PROFILE_ID_STATUS[idStatus] ?? "non envoyée"}
        </p>
      )}
      <DocumentList documents={documents} statusMap={DOCUMENT_STATUS} categoryLabels={categoryLabels} />
    </div>
  );
}

function QueueItem({ item, categoryLabels, busy, onApprove, onReject, canDecide }) {
  const [expanded, setExpanded] = useState(false);
  const isSpecialty = item.kind === "trainer_category";
  const pendingDocs = item.documents_pending ?? 0;
  const approveBlocked = isSpecialty && pendingDocs > 0;

  const title =
    item.kind === "center" ? item.owner_name : `${item.label}${item.owner_name ? ` · ${item.owner_name}` : ""}`;

  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-medium">{title || "Sans nom"}</p>
          {item.category_code && (
            <p className="text-muted-foreground text-sm">{categoryLabels[item.category_code] ?? item.category_code}</p>
          )}
          {item.kind === "center" ? (
            <p className="text-muted-foreground text-xs">
              Inscrit le {formatDate(item.submitted_at)} · 4 documents légaux validés
            </p>
          ) : (
            <DocumentMeta
              number={item.number}
              issuedAt={item.issued_at}
              expiresAt={item.expires_at}
              submittedAt={item.submitted_at}
            />
          )}
          {approveBlocked && (
            <p className="text-amber-700 text-xs dark:text-amber-400">
              {pendingDocs} pièce{pendingDocs > 1 ? "s" : ""} encore à examiner dans « Documents des formateurs ».
            </p>
          )}
        </div>

        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
          {item.file_path && <ViewDocumentButton filePath={item.file_path} title={title} />}
          {isSpecialty && (
            <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
              Pièces
              <ChevronDown
                className={`ml-1 size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </Button>
          )}
          {canDecide ? (
            <>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => onReject(item)}>
                <X className="mr-1.5 size-3.5" aria-hidden="true" />
                Refuser
              </Button>
              <Button
                size="sm"
                disabled={busy || approveBlocked}
                onClick={() => onApprove(item)}
                title={approveBlocked ? "Examinez d'abord les pièces en attente" : undefined}
              >
                {busy ? (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="mr-1.5 size-3.5" aria-hidden="true" />
                )}
                {item.kind === "center" ? "Valider le centre" : "Valider"}
              </Button>
            </>
          ) : (
            <span className="text-muted-foreground text-xs">Lecture seule</span>
          )}
        </div>
      </div>

      {isSpecialty && expanded && (
        <SpecialtyDocuments
          trainerId={item.owner_id}
          categoryCode={item.category_code}
          categoryLabels={categoryLabels}
        />
      )}
    </li>
  );
}

/**
 * File de validation de la feature formation (RPC admin_training_review_queue).
 * Chaque décision notifie l'intéressé par trigger (notification + email).
 */
export default function TrainingValidationPage() {
  const access = useAdminAccess();
  const [queue, setQueue] = useState([]);
  const [categoryLabels, setCategoryLabels] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [rejecting, setRejecting] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, labels] = await Promise.all([
      supabase.rpc("admin_training_review_queue"),
      fetchCategoryLabels(),
    ]);
    if (error) toast.error(errorMessage(error, "Impossible de charger la file de validation."));
    setQueue(data ?? []);
    setCategoryLabels(labels);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function approve(item) {
    setBusyKey(itemKey(item));
    const { error } = await decide(item, true);
    setBusyKey(null);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(item.kind === "center" ? "Centre validé." : "Validé.");
    // Une validation peut faire apparaître d'autres éléments (centre prêt, spécialité débloquée)
    load();
  }

  async function reject(reason) {
    const item = rejecting;
    const { error } = await decide(item, false, reason);
    if (error) {
      toast.error(errorMessage(error));
      return false;
    }
    toast.success("Refus enregistré, l'intéressé est prévenu.");
    load();
    return true;
  }

  const byKind = (kind) => queue.filter((item) => item.kind === kind);
  // Onglets selon le droit « Voir » ; décisions selon « Valider »
  const tabs = TABS.filter(({ kind }) => can(access, KIND_MODULE[kind]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Validation formation</h1>
          <p className="text-muted-foreground text-sm">
            Documents des centres et des formateurs, spécialités et centres à valider. L&apos;intéressé est notifié à
            chaque décision.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Actualiser
        </Button>
      </div>

      <Tabs key={tabs[0]?.kind ?? "none"} defaultValue={tabs[0]?.kind}>
        <TabsList className="h-auto flex-wrap">
          {tabs.map(({ kind, label, icon: Icon }) => {
            const count = byKind(kind).length;
            return (
              <TabsTrigger key={kind} value={kind} className="gap-1.5">
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
                {count > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 tabular-nums">
                    {count}
                  </Badge>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {tabs.map(({ kind }) => {
          const items = byKind(kind);
          return (
            <TabsContent key={kind} value={kind} className="mt-4">
              {loading && queue.length === 0 ? (
                <div className="flex flex-col gap-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyTitle>Rien à valider</EmptyTitle>
                    <EmptyDescription>{EMPTY_TEXT[kind]}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="flex flex-col gap-3">
                  {items.map((item) => (
                    <QueueItem
                      key={itemKey(item)}
                      item={item}
                      categoryLabels={categoryLabels}
                      busy={busyKey === itemKey(item)}
                      onApprove={approve}
                      onReject={setRejecting}
                      canDecide={can(access, KIND_MODULE[kind], "validate")}
                    />
                  ))}
                </ul>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={rejecting?.kind === "center" ? "Refuser le centre" : "Refuser"}
        description={
          rejecting ? [rejecting.label, rejecting.owner_name].filter(Boolean).join(" · ") || undefined : undefined
        }
        onConfirm={reject}
      />
    </div>
  );
}
