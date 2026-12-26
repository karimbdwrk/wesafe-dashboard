"use client";
"use no memo";

import * as React from "react";
import { useCallback, useEffect, useState } from "react";

import { Building2, Copy, Landmark, Mars, Pencil, Signature, Stamp, Venus, Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { DataTableColumnHeader } from "../../../../../components/data-table/data-table-column-header";
import { withDndColumn } from "../../../../../components/data-table/table-utils";
import { companyRecap, DocumentRecap } from "./account-review";
import { dashboardColumns } from "./columns";
import { CompanyEditSheet, ProfileEditSheet } from "./edit-sheets";
import {
  DecisionPicker,
  DocumentPreview,
  documentDecisions,
  fileKind,
  ReasonField,
  ReviewContent,
  ReviewField,
  reviewInputClass,
} from "./review-dialog";
import { UsersBrowser } from "./users-browser";

// import type { sectionSchema } from "./schema";

// import type { sectionSchema } from "./schema";

import { toast } from "sonner";

import { fetchPendingProDocuments } from "@/lib/admin/pending";
import { useSignedUrl } from "@/lib/storage/signed-url";
import { supabase } from "@/lib/supabase/supabaseClient";

const COMPANY_DECISIONS = [
  { key: "pending", label: "En attente", description: "Le compte reste en cours de vérification." },
  { key: "active", label: "Active", description: "L'entreprise peut publier des offres et recruter." },
  { key: "rejected", label: "Refusée", description: "Le compte est refusé. Le motif est envoyé à l'entreprise." },
  { key: "suspended", label: "Suspendue", description: "Le compte est temporairement suspendu." },
];

function _getCompanyStatusBadge(status) {
  switch (status) {
    case "active":
      return { color: "success", label: "Active" };
    case "pending":
      return { color: "warning", label: "En attente" };
    case "rejected":
      return { color: "outline", label: "Refusé" };
    case "suspended":
      return { color: "destructive", label: "Suspendue" };
    default:
      return { color: "outline", label: "Non défini" };
  }
}

function getBucketAndPath(url) {
  // Gère tous les types Supabase : public, authenticated, sign, etc.
  const match = url.match(/storage\/v1\/object\/[^/]+\/([^/]+)\/([^?#]+)/);
  if (!match) return null;
  return { bucket: match[1], path: match[2] };
}

function _ImageWithSignedUrl({ url, alt }) {
  const [signedUrl, setSignedUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
    setLoading(true);

    // URL déjà signée → directe
    if (url.includes("token=")) {
      setSignedUrl(url);
      setLoading(false);
      return;
    }

    // Signe TOUJOURS pour contourner le RLS, même sur bucket public
    const info = getBucketAndPath(url);
    if (!info) {
      setSignedUrl("");
      setLoading(false);
      return;
    }
    supabase.storage
      .from(info.bucket)
      .createSignedUrl(decodeURIComponent(info.path), 60 * 10)
      .then(({ data, error }) => {
        if (data?.signedUrl) {
          setSignedUrl(data.signedUrl);
          setLoading(false);
        } else {
          setError(true);
          setLoading(false);
          console.error("Erreur Supabase signedUrl:", error?.message);
        }
      });
  }, [url]);

  if (loading) {
    return <div className="text-gray-400 text-xs">Chargement de l'image...</div>;
  }
  if (error || !signedUrl) {
    return <div className="text-red-500 text-xs">Image inaccessible (privée ou expirée)</div>;
  }
  return (
    <img src={signedUrl} alt={alt} className="mb-2 h-24 max-w-full rounded border" onError={() => setError(true)} />
  );
}

function _parseDate(str) {
  if (!str) return null;
  const [dd, mm, yyyy] = str.split("-");
  if (!dd || !mm || !yyyy) return null;
  return new Date(`${yyyy}-${mm}-${dd}`);
}

function _formatDateDDMMYYYY(date) {
  if (!date) return "";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

const contractTypeLabel = {
  full_time: "CDI",
  part_time: "CDD",
  freelance: "Freelance",
  internship: "Stage",
  apprentice: "Alternance",
};

const _jobsColumns = [
  {
    id: "company_avatar",
    header: "Entreprise",
    cell: ({ row }) => {
      const logoUrl = row.original.companies?.logo_url;
      const name = row.original.companies?.name;
      return (
        <div className="flex items-center gap-2">
          {logoUrl ? (
            <img src={logoUrl} alt={name || "logo"} className="h-8 w-8 shrink-0 rounded-full border object-cover" />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted">
              <span className="text-muted-foreground text-xs">{name?.[0]?.toUpperCase() || "?"}</span>
            </div>
          )}
          <span className="max-w-30 truncate text-sm">{name || "—"}</span>
        </div>
      );
    },
    enableSorting: false,
  },
  {
    accessorKey: "title",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Titre" />,
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5">
        <a
          href={`http://localhost:3000/jobs/${row.original.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium hover:underline"
        >
          {row.original.title || "—"}
        </a>
        {row.original.isLastMinute && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Zap className="h-3.5 w-3.5 shrink-0 cursor-default text-yellow-500" fill="currentColor" />
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-1.5">
                <Zap className="h-3 w-3 text-yellow-500" fill="currentColor" />
                <span>Last Minute</span>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    ),
  },
  {
    accessorKey: "city",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Ville" />,
    cell: ({ row }) => (
      <span className="text-sm">
        {row.original.city ? `${row.original.city} (${row.original.department_code})` : "—"}
      </span>
    ),
  },
  {
    accessorKey: "category",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Catégorie" />,
    cell: ({ row }) =>
      row.original.category ? (
        <Badge variant="outline">{row.original.category}</Badge>
      ) : (
        <span className="text-muted-foreground text-xs">—</span>
      ),
  },
  {
    accessorKey: "contract_type",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Contrat" />,
    cell: ({ row }) => {
      const ct = row.original.contract_type;
      return ct ? (
        <Badge variant="secondary">{contractTypeLabel[ct] ?? ct}</Badge>
      ) : (
        <span className="text-muted-foreground text-xs">—</span>
      );
    },
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Statut" />,
    cell: ({ row }) => {
      const status = row.original.status;
      const config = {
        draft: { dot: "bg-yellow-400", label: "Brouillon" },
        published: { dot: "bg-green-500", label: "Publié" },
        archived: { dot: "bg-red-500", label: "Archivé" },
      };
      const { dot, label } = config[status] ?? {
        dot: "bg-gray-400",
        label: status ?? "—",
      };
      return (
        <button
          type="button"
          className="focus:outline-none"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent("openJobStatusDialog", {
                detail: row.original,
              }),
            )
          }
        >
          <Badge variant="outline" className="flex w-fit cursor-pointer items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${dot} shrink-0`} />
            {label}
          </Badge>
        </button>
      );
    },
  },
  {
    id: "applications_count",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Candidatures" />,
    cell: ({ row }) => {
      const count = row.original.applications?.[0]?.count ?? 0;
      return (
        <Badge variant={count > 0 ? "secondary" : "outline"} className="tabular-nums">
          {count}
        </Badge>
      );
    },
    enableSorting: false,
  },
  {
    accessorKey: "start_date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Début" />,
    cell: ({ row }) => {
      const d = row.original.start_date;
      return (
        <span className="whitespace-nowrap text-muted-foreground text-sm">
          {d ? new Date(d).toLocaleDateString("fr-FR") : "—"}
        </span>
      );
    },
  },
  {
    accessorKey: "end_date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Fin" />,
    cell: ({ row }) => {
      const d = row.original.end_date;
      return (
        <span className="whitespace-nowrap text-muted-foreground text-sm">
          {d ? new Date(d).toLocaleDateString("fr-FR") : "—"}
        </span>
      );
    },
  },
  {
    id: "actions",
    header: "",
    cell: ({ row }) => (
      <Button
        variant="ghost"
        size="icon"
        onClick={() =>
          window.dispatchEvent(
            new CustomEvent("openJobSheet", {
              detail: row.original,
            }),
          )
        }
      >
        <Pencil className="h-4 w-4" />
      </Button>
    ),
    enableSorting: false,
    size: 40,
  },
];

const applicationStatusConfig = {
  applied: { dot: "bg-blue-500", label: "Candidature" },
  selected: { dot: "bg-yellow-400", label: "Sélectionné" },
  contract_sent: { dot: "bg-purple-500", label: "Contrat envoyé" },
  contract_signed_pro: { dot: "bg-green-500", label: "Contrat signé" },
  rejected: { dot: "bg-red-500", label: "Refusé" },
};

function CandidateAvatar({ avatarUrl, firstname, lastname }) {
  const [imgError, setImgError] = useState(false);
  const initials = `${firstname?.[0] || ""}${lastname?.[0] || ""}`.toUpperCase() || "?";

  if (!avatarUrl || imgError) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black">
        <span className="font-semibold text-white text-xs leading-none">{initials}</span>
      </div>
    );
  }
  return (
    <img
      src={avatarUrl}
      alt={`${firstname} ${lastname}`}
      className="h-8 w-8 shrink-0 rounded-full border object-cover"
      onError={() => setImgError(true)}
    />
  );
}

const _applicationsColumns = [
  {
    id: "company",
    header: "Entreprise",
    cell: ({ row }) => {
      const logoUrl = row.original.companies?.logo_url;
      const name = row.original.companies?.name;
      return (
        <div className="flex items-center gap-2">
          {logoUrl ? (
            <img src={logoUrl} alt={name || "logo"} className="h-8 w-8 shrink-0 rounded-full border object-cover" />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted">
              <span className="text-muted-foreground text-xs">{name?.[0]?.toUpperCase() || "?"}</span>
            </div>
          )}
          <span className="max-w-30 truncate text-sm">{name || "—"}</span>
        </div>
      );
    },
    enableSorting: false,
  },
  {
    id: "job_title",
    accessorFn: (row) => row.jobs?.title ?? "",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Offre d'emploi" />,
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5">
        <span className="truncate font-medium text-sm">{row.original.jobs?.title || "—"}</span>
        {row.original.jobs?.isLastMinute && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Zap className="h-3.5 w-3.5 shrink-0 cursor-default text-yellow-500" fill="currentColor" />
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-1.5">
                <Zap className="h-3 w-3 text-yellow-500" fill="currentColor" />
                <span>Last Minute</span>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    ),
    size: 200,
  },
  {
    id: "candidate",
    header: "Candidat",
    cell: ({ row }) => {
      const avatarUrl = row.original.profiles?.avatar_url;
      const firstname = row.original.profiles?.firstname || "";
      const lastname = row.original.profiles?.lastname || "";
      const fullName = `${lastname} ${firstname}`.trim() || "—";
      return (
        <div className="flex items-center gap-2">
          <CandidateAvatar avatarUrl={avatarUrl} firstname={firstname} lastname={lastname} />
          <span className="max-w-35 truncate text-sm">{fullName}</span>
        </div>
      );
    },
    enableSorting: false,
  },
  {
    id: "current_status",
    accessorKey: "current_status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Statut" />,
    cell: ({ row }) => {
      const status = row.original.current_status;
      const config = applicationStatusConfig[status] || {
        dot: "bg-gray-400",
        label: status ?? "—",
      };
      return (
        <Badge variant="outline" className="flex w-fit items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${config.dot} shrink-0`} />
          {config.label}
        </Badge>
      );
    },
  },
];

async function sendCompanyStatusNotification({ company, newStatus, rejectReason }) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !company.id) return;

  const statusMessages = {
    active: {
      title: "🎉 Votre compte entreprise est maintenant actif !",
      body: "Votre dossier a été vérifié et validé. Vous avez désormais accès à toutes les fonctionnalités WeSafe pour recruter vos agents.",
    },
    pending: {
      title: "Votre dossier est en cours de vérification",
      body: "Notre équipe examine votre dossier. Vous serez notifié dès que la vérification sera terminée.",
    },
    rejected: {
      title: "Votre dossier n'a pas pu être validé",
      body: "Certains documents n'ont pas pu être acceptés. Veuillez les mettre à jour depuis l'application et soumettre à nouveau.",
    },
    suspended: {
      title: "Votre compte a été suspendu",
      body: "Votre compte est temporairement suspendu. Veuillez contacter le support WeSafe pour plus d'informations.",
    },
  };

  const message = statusMessages[newStatus] ?? {
    title: "Votre compte a été mis à jour",
    body: `Le statut de votre compte est désormais : ${newStatus}.`,
  };

  // Notification in-app
  await supabase.from("notifications").insert({
    actor_id: user.id,
    recipient_id: company.id,
    type: "company_status_update",
    title: message.title,
    body: message.body,
    entity_type: "company_review",
    entity_id: company.id,
    is_read: false,
    metadata: { screen: "notifications" },
  });

  // E-mail via Edge Function
  if (company.email) {
    try {
      await supabase.functions.invoke("send-company-status-email", {
        body: {
          email: company.email,
          companyName: company.name || "votre entreprise",
          status: newStatus,
          statusDate: new Date().toISOString(),
          reason: rejectReason || undefined,
        },
      });
    } catch (err) {
      console.error("[sendCompanyStatusNotification] Erreur envoi email:", err);
    }
  }
}

/** Table ou colonne absente (migration 20270202090000 pas encore appliquée). */
const MISSING_SCHEMA = new Set(["42P01", "PGRST205", "42703", "PGRST204"]);

/**
 * Motif d'un refus gardé pour l'intéressé : signature du candidat dans
 * profile_sensitive, K-BIS / signature / tampon d'une entreprise dans
 * company_review_reasons (effacés en base quand le statut n'est plus « refusé »).
 */
async function saveReviewReason(table, id, column, value) {
  const { error } = await supabase.from(table).upsert({ id, [column]: value || null });
  if (error && !MISSING_SCHEMA.has(error.code)) {
    console.error("[saveReviewReason]", error);
    toast.error("Le motif du refus n'a pas pu être enregistré.");
  }
}

async function loadReviewReason(table, id, column) {
  // Toutes les colonnes : celles des motifs n'existent qu'après la migration
  const { data, error } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
  return error ? "" : (data?.[column] ?? "");
}

/** Corps d'une notification de refus : motif puis marche à suivre. */
const rejectedBody = (reason, next) => `${reason ? `Motif : ${reason} ` : ""}${next}`;

async function sendKbisStatusNotification({ company, newStatus, rejectReason }) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !company.id) return;

  const statusMessages = {
    verified: {
      title: "✅ Votre KBIS a été vérifié et validé",
      body: "Votre KBIS a été examiné et validé par notre équipe. Votre dossier entreprise est à jour.",
    },
    pending: {
      title: "Votre KBIS est en cours de vérification",
      body: "Notre équipe examine votre KBIS. Vous serez notifié dès que la vérification sera terminée.",
    },
    rejected: {
      title: "Votre K-BIS a été refusé",
      body: rejectedBody(rejectReason, "Envoyez un nouveau K-BIS depuis vos documents."),
    },
  };

  const message = statusMessages[newStatus] ?? {
    title: "Votre KBIS a été mis à jour",
    body: `Le statut de votre KBIS est désormais : ${newStatus}.`,
  };

  // Notification in-app
  await supabase.from("notifications").insert({
    actor_id: user.id,
    recipient_id: company.id,
    type: "kbis_status_update",
    title: message.title,
    body: message.body,
    entity_type: "kbis_review",
    entity_id: company.id,
    is_read: false,
    metadata: { screen: "kbisdocumentverification" },
  });

  // E-mail via Edge Function
  if (company.email) {
    try {
      await supabase.functions.invoke("send-kbis-status-email", {
        body: {
          email: company.email,
          companyName: company.name || "votre entreprise",
          status: newStatus,
          reason: rejectReason || undefined,
        },
      });
    } catch (err) {
      console.error("[sendKbisStatusNotification] Erreur envoi email:", err);
    }
  }
}

async function sendDocumentNotification({
  recipientId,
  recipientEmail,
  recipientName,
  documentLabel,
  notifType,
  entityType,
  entityId,
  newStatus,
  rejectReason,
  feminine = false,
  nextStep = "Envoyez un nouveau document depuis vos documents.",
}) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !recipientId) return;

  const e = feminine ? "e" : "";
  const statusMessages = {
    verified: {
      title: `Votre ${documentLabel} a été validé${e}`,
      body: `Votre ${documentLabel} a été vérifié${e} et validé${e} par notre équipe.`,
    },
    rejected: {
      title: `Votre ${documentLabel} a été refusé${e}`,
      body: rejectedBody(rejectReason, nextStep),
    },
    pending: {
      title: `Votre ${documentLabel} est en cours de vérification`,
      body: `Notre équipe examine votre ${documentLabel}. Vous serez notifié dès que la vérification sera terminée.`,
    },
  };

  const message = statusMessages[newStatus] ?? {
    title: `Votre ${documentLabel} a été mis à jour`,
    body: `Le statut de votre ${documentLabel} est désormais : ${newStatus}.`,
  };

  // Notification in-app
  await supabase.from("notifications").insert({
    actor_id: user.id,
    recipient_id: recipientId,
    type: notifType,
    title: message.title,
    body: message.body,
    entity_type: entityType,
    entity_id: entityId,
    is_read: false,
    metadata: { screen: "notifications" },
  });

  // E-mail via Edge Function
  if (recipientEmail) {
    try {
      await supabase.functions.invoke("send-document-status-email", {
        body: {
          email: recipientEmail,
          recipientName,
          documentLabel,
          feminine,
          status: newStatus,
          reason: newStatus === "rejected" ? rejectReason || undefined : undefined,
        },
      });
    } catch (err) {
      console.error("[sendDocumentNotification] Erreur envoi email:", err);
    }
  }
}

/**
 * Comptes d'un type : `kind` = "profiles" (page Candidats) ou "companies"
 * (page Entreprises). Filtre « En attente » initialisable par l'URL
 * (?filtre=en-attente), fiche par ?id=<id>.
 */
const NO_ROWS = [];

export function DataTable({
  kind = "profiles",
  data: initialData = NO_ROWS,
  companies: initialCompaniesData = NO_ROWS,
}) {
  const [data, setData] = React.useState(initialData);
  const [companiesData, setCompaniesData] = React.useState(initialCompaniesData);
  const tab = kind;
  const [pendingOnly, setPendingOnly] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("filtre") === "en-attente") setPendingOnly(true);
  }, []);

  // Documents pro (CNAPS, diplômes, certifications) à vérifier, par candidat
  const [proDocs, setProDocs] = useState(() => new Map());
  const refreshProDocs = React.useCallback(() => {
    fetchPendingProDocuments().then(setProDocs);
  }, []);
  useEffect(() => {
    refreshProDocs();
  }, [refreshProDocs]);
  const [_jobsData, setJobsData] = useState([]);
  const [_applicationsData, setApplicationsData] = useState([]);
  const [communeResults, setCommuneResults] = useState([]);
  const [selectedCommune, setSelectedCommune] = useState(null);

  const [selectedProfile, setSelectedProfile] = useState(null);
  const [formData, setFormData] = useState({});

  const [companyDialogOpen, setCompanyDialogOpen] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [newStatus, setNewStatus] = useState("");
  const [companyRejectReason, setCompanyRejectReason] = useState("");

  const [kbisDialogOpen, setKbisDialogOpen] = useState(false);
  const [newKbisStatus, setNewKbisStatus] = useState("");
  const [signedKbisUrl, setSignedKbisUrl] = useState("");
  const [kbisUrlLoading, setKbisUrlLoading] = useState(false);
  const [newSiret, setNewSiret] = useState("");

  const [signatureDialogOpen, setSignatureDialogOpen] = useState(false);
  const [selectedSignatureProfile, setSelectedSignatureProfile] = useState(null);
  const [newSignatureStatus, setNewSignatureStatus] = useState("");
  // Motif du refus de la modale ouverte (signature, K-BIS, tampon) et sa valeur enregistrée
  const [reviewReason, setReviewReason] = useState("");
  const [savedReviewReason, setSavedReviewReason] = useState("");
  const openReviewReason = useCallback((table, id, column, status) => {
    setReviewReason("");
    setSavedReviewReason("");
    if (status !== "rejected" || !id) return;
    loadReviewReason(table, id, column).then((r) => {
      setReviewReason(r);
      setSavedReviewReason(r);
    });
  }, []);
  /** Enregistrable : statut changé, ou motif d'un refus modifié ; motif exigé pour refuser. */
  const reviewCanSave = (status, current) =>
    !!status &&
    (status !== "rejected" || !!reviewReason.trim()) &&
    (status !== current || (status === "rejected" && reviewReason.trim() !== savedReviewReason.trim()));
  const reasonFor = (status) => (status === "rejected" ? reviewReason.trim() : "");
  const [signedSignatureUrl, setSignedSignatureUrl] = useState("");

  const [companySignatureDialogOpen, setCompanySignatureDialogOpen] = useState(false);
  const [selectedCompanySignature, setSelectedCompanySignature] = useState(null);
  const [newCompanySignatureStatus, setNewCompanySignatureStatus] = useState("");

  const [companyStampDialogOpen, setCompanyStampDialogOpen] = useState(false);
  const [selectedCompanyStamp, setSelectedCompanyStamp] = useState(null);
  // Signatures et tampons : buckets privés, aperçus par lien temporaire
  const signatureSrc = useSignedUrl(signedSignatureUrl);
  const companySignatureSrc = useSignedUrl(selectedCompanySignature?.signature_url);
  const companyStampSrc = useSignedUrl(selectedCompanyStamp?.stamp_url);
  const [newCompanyStampStatus, setNewCompanyStampStatus] = useState("");

  const [companySheetOpen, setCompanySheetOpen] = useState(false);
  const [formDataCompany, setFormDataCompany] = useState({});

  const [jobSheetOpen, setJobSheetOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobFormData, setJobFormData] = useState({});
  const [jobStatusDialogOpen, setJobStatusDialogOpen] = useState(false);
  const [newJobStatus, setNewJobStatus] = useState("");

  useEffect(() => {
    function handleOpenCompanySheet(e) {
      setSelectedCompany(e.detail);
      setFormDataCompany({
        name: e.detail.name || "",
        email: e.detail.email || "",
        stripe_customer_id: e.detail.stripe_customer_id || "",
        description: e.detail.description || "",
      });
      setCompanySheetOpen(true);
    }
    window.addEventListener("openCompanySheet", handleOpenCompanySheet);
    return () => {
      window.removeEventListener("openCompanySheet", handleOpenCompanySheet);
    };
  }, []);

  useEffect(() => {
    function handleOpenJobSheet(e) {
      setSelectedJob(e.detail);
      setJobFormData({
        title: e.detail.title || "",
      });
      setJobSheetOpen(true);
    }
    window.addEventListener("openJobSheet", handleOpenJobSheet);
    return () => {
      window.removeEventListener("openJobSheet", handleOpenJobSheet);
    };
  }, []);

  useEffect(() => {
    function handleOpenJobStatusDialog(e) {
      setSelectedJob(e.detail);
      setNewJobStatus(e.detail.status || "");
      setJobStatusDialogOpen(true);
    }
    window.addEventListener("openJobStatusDialog", handleOpenJobStatusDialog);
    return () => {
      window.removeEventListener("openJobStatusDialog", handleOpenJobStatusDialog);
    };
  }, []);

  async function handleUpdateJobStatus() {
    const { error } = await supabase.from("jobs").update({ status: newJobStatus }).eq("id", selectedJob.id);
    if (!error) {
      toast.success("Statut mis à jour !");
      setJobStatusDialogOpen(false);
      setJobsData((prev) => prev.map((j) => (j.id === selectedJob.id ? { ...j, status: newJobStatus } : j)));
    } else {
      toast.error(`Erreur : ${error.message}`);
    }
  }

  function _handleChangeCompany(e) {
    setFormDataCompany({
      ...formDataCompany,
      [e.target.name]: e.target.value,
    });
  }

  async function handleUpdateCompany() {
    const { data, error } = await supabase
      .from("companies")
      .update({
        name: formDataCompany.name,
        email: formDataCompany.email,
        description: formDataCompany.description,
      })
      .eq("id", selectedCompany.id)
      .select();
    if (!error && data && data.length > 0) {
      toast.success("Entreprise mise à jour !");
      setCompanySheetOpen(false);
      setCompaniesData((prev) =>
        prev.map((company) => (company.id === selectedCompany.id ? { ...company, ...formDataCompany } : company)),
      );
    } else {
      toast.error(`Erreur lors de la mise à jour : ${error?.message || "Inconnue"}`);
    }
  }

  function formatSiret(siret) {
    if (!siret) return "";
    const digits = siret.replace(/\D/g, "");
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4");
  }

  useEffect(() => {
    function handleOpenKbisStatusDialog(e) {
      setSelectedCompany(e.detail);
      setNewKbisStatus(e.detail.kbis_verification_status);
      setNewSiret(e.detail.siret || "");
      openReviewReason(
        "company_review_reasons",
        e.detail.id,
        "kbis_rejection_reason",
        e.detail.kbis_verification_status,
      );
      setKbisDialogOpen(true);
    }
    window.addEventListener("openKbisStatusDialog", handleOpenKbisStatusDialog);
    return () => {
      window.removeEventListener("openKbisStatusDialog", handleOpenKbisStatusDialog);
    };
  }, [openReviewReason]);

  useEffect(() => {
    function handleOpenCompanySignatureDialog(e) {
      setSelectedCompanySignature(e.detail);
      setNewCompanySignatureStatus(e.detail.signature_status || "");
      openReviewReason("company_review_reasons", e.detail.id, "signature_rejection_reason", e.detail.signature_status);
      setCompanySignatureDialogOpen(true);
    }
    window.addEventListener("openCompanySignatureDialog", handleOpenCompanySignatureDialog);
    return () => window.removeEventListener("openCompanySignatureDialog", handleOpenCompanySignatureDialog);
  }, [openReviewReason]);

  async function handleUpdateCompanySignatureStatus() {
    const { error } = await supabase
      .from("companies")
      .update({ signature_status: newCompanySignatureStatus })
      .eq("id", selectedCompanySignature.id);
    if (!error) {
      const reason = reasonFor(newCompanySignatureStatus);
      const changed = newCompanySignatureStatus !== selectedCompanySignature.signature_status;
      if (reason || changed)
        await saveReviewReason(
          "company_review_reasons",
          selectedCompanySignature.id,
          "signature_rejection_reason",
          reason,
        );
      toast.success("Statut de signature mis à jour !");
      setCompanySignatureDialogOpen(false);
      setCompaniesData((prev) =>
        prev.map((c) =>
          c.id === selectedCompanySignature.id ? { ...c, signature_status: newCompanySignatureStatus } : c,
        ),
      );
      if (changed)
        await sendDocumentNotification({
          recipientId: selectedCompanySignature.id,
          recipientEmail: selectedCompanySignature.email,
          recipientName: selectedCompanySignature.name || "votre entreprise",
          documentLabel: "signature",
          feminine: true,
          nextStep: "Refaites votre signature dans l'application WeSafe.",
          notifType: "document_status_update",
          entityType: "signature_review",
          entityId: selectedCompanySignature.id,
          newStatus: newCompanySignatureStatus,
          rejectReason: reason,
        });
    } else {
      toast.error(`Erreur : ${error?.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    function handleOpenCompanyStampDialog(e) {
      setSelectedCompanyStamp(e.detail);
      setNewCompanyStampStatus(e.detail.stamp_status || "");
      openReviewReason("company_review_reasons", e.detail.id, "stamp_rejection_reason", e.detail.stamp_status);
      setCompanyStampDialogOpen(true);
    }
    window.addEventListener("openCompanyStampDialog", handleOpenCompanyStampDialog);
    return () => window.removeEventListener("openCompanyStampDialog", handleOpenCompanyStampDialog);
  }, [openReviewReason]);

  async function handleUpdateCompanyStampStatus() {
    const { error } = await supabase
      .from("companies")
      .update({ stamp_status: newCompanyStampStatus })
      .eq("id", selectedCompanyStamp.id);
    if (!error) {
      const reason = reasonFor(newCompanyStampStatus);
      const changed = newCompanyStampStatus !== selectedCompanyStamp.stamp_status;
      if (reason || changed)
        await saveReviewReason("company_review_reasons", selectedCompanyStamp.id, "stamp_rejection_reason", reason);
      toast.success("Statut du tampon mis à jour !");
      setCompanyStampDialogOpen(false);
      setCompaniesData((prev) =>
        prev.map((c) => (c.id === selectedCompanyStamp.id ? { ...c, stamp_status: newCompanyStampStatus } : c)),
      );
      if (changed)
        await sendDocumentNotification({
          recipientId: selectedCompanyStamp.id,
          recipientEmail: selectedCompanyStamp.email,
          recipientName: selectedCompanyStamp.name || "votre entreprise",
          documentLabel: "tampon",
          nextStep: "Envoyez un nouveau tampon depuis vos documents.",
          notifType: "document_status_update",
          entityType: "stamp_review",
          entityId: selectedCompanyStamp.id,
          newStatus: newCompanyStampStatus,
          rejectReason: reason,
        });
    } else {
      toast.error(`Erreur : ${error?.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    function handleOpenSignatureDialog(e) {
      setSelectedSignatureProfile(e.detail);
      setNewSignatureStatus(e.detail.signature_status || "");
      openReviewReason("profile_sensitive", e.detail.id, "signature_rejection_reason", e.detail.signature_status);
      // Lien signé au rendu (useSignedUrl), le bucket signatures devient privé
      setSignedSignatureUrl(e.detail.signature_url || "");
      setSignatureDialogOpen(true);
    }
    window.addEventListener("openSignatureDialog", handleOpenSignatureDialog);
    return () => window.removeEventListener("openSignatureDialog", handleOpenSignatureDialog);
  }, [openReviewReason]);

  async function handleUpdateSignatureStatus() {
    const { error } = await supabase
      .from("profiles")
      .update({ signature_status: newSignatureStatus })
      .eq("id", selectedSignatureProfile.id);
    if (!error) {
      const reason = reasonFor(newSignatureStatus);
      const changed = newSignatureStatus !== selectedSignatureProfile.signature_status;
      if (reason || changed)
        await saveReviewReason("profile_sensitive", selectedSignatureProfile.id, "signature_rejection_reason", reason);
      toast.success("Statut de signature mis à jour !");
      setSignatureDialogOpen(false);
      setData((prev) =>
        prev.map((p) => (p.id === selectedSignatureProfile.id ? { ...p, signature_status: newSignatureStatus } : p)),
      );
      if (changed)
        await sendDocumentNotification({
          recipientId: selectedSignatureProfile.id,
          recipientEmail: selectedSignatureProfile.email,
          recipientName: selectedSignatureProfile.firstname || selectedSignatureProfile.email || "Candidat",
          documentLabel: "signature",
          feminine: true,
          nextStep: "Refaites votre signature dans l'application WeSafe.",
          notifType: "document_status_update",
          entityType: "signature_review",
          entityId: selectedSignatureProfile.id,
          newStatus: newSignatureStatus,
          rejectReason: reason,
        });
    } else {
      toast.error(`Erreur : ${error?.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    console.log("Profil sélectionné pour signature :", selectedSignatureProfile);
  }, [selectedSignatureProfile]);

  async function handleUpdateKbisStatus() {
    const siretToSend = newSiret.replace(/\D/g, "");
    const { data, error } = await supabase
      .from("companies")
      .update({
        kbis_verification_status: newKbisStatus,
        siret: siretToSend,
      })
      .eq("id", selectedCompany.id)
      .select();
    if (!error && data && data.length > 0) {
      const reason = reasonFor(newKbisStatus);
      const changed = newKbisStatus !== selectedCompany.kbis_verification_status;
      if (reason || changed)
        await saveReviewReason("company_review_reasons", selectedCompany.id, "kbis_rejection_reason", reason);
      toast.success("Statut KBIS mis à jour !");
      setKbisDialogOpen(false);
      // Mise à jour locale si besoin
      setCompaniesData((prev) =>
        prev.map((company) =>
          company.id === selectedCompany.id
            ? {
                ...company,
                kbis_verification_status: newKbisStatus,
                siret: newSiret,
              }
            : company,
        ),
      );
      if (changed)
        await sendKbisStatusNotification({ company: selectedCompany, newStatus: newKbisStatus, rejectReason: reason });
    } else {
      toast.error(`Erreur lors de la mise à jour : ${error?.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    async function fetchSignedUrl() {
      setKbisUrlLoading(!!selectedCompany?.kbis_url);
      if (selectedCompany?.kbis_url) {
        const info = getBucketAndPath(selectedCompany.kbis_url);
        if (info) {
          const { data, error } = await supabase.storage.from(info.bucket).createSignedUrl(info.path, 60 * 10); // 10 min
          if (data?.signedUrl) setSignedKbisUrl(data.signedUrl);
          else setSignedKbisUrl("");
        } else {
          setSignedKbisUrl("");
        }
      } else {
        setSignedKbisUrl("");
      }
      setKbisUrlLoading(false);
    }
    fetchSignedUrl();
  }, [selectedCompany]);

  useEffect(() => {
    function handleOpenCompanyStatusDialog(e) {
      setSelectedCompany(e.detail);
      setNewStatus(e.detail.company_status);
      setCompanyRejectReason(e.detail.reject_message ?? "");
      setCompanyDialogOpen(true);
    }
    window.addEventListener("openCompanyStatusDialog", handleOpenCompanyStatusDialog);
    return () => {
      window.removeEventListener("openCompanyStatusDialog", handleOpenCompanyStatusDialog);
    };
  }, []);

  async function handleUpdateStatus() {
    if ((newStatus === "suspended" || newStatus === "rejected") && !companyRejectReason.trim()) return;
    const updatePayload = { company_status: newStatus };
    if (newStatus === "suspended" || newStatus === "rejected") {
      updatePayload.reject_message = companyRejectReason.trim() || null;
    } else {
      updatePayload.reject_message = null;
    }
    const { data, error } = await supabase
      .from("companies")
      .update(updatePayload)
      .eq("id", selectedCompany.id)
      .select();
    if (!error) {
      toast.success("Statut mis à jour avec succès !");
      setCompanyDialogOpen(false);
      setCompaniesData((prev) =>
        prev.map((company) =>
          company.id === selectedCompany.id
            ? { ...company, company_status: newStatus, reject_message: updatePayload.reject_message }
            : company,
        ),
      );
      await sendCompanyStatusNotification({
        company: selectedCompany,
        newStatus,
        rejectReason: newStatus === "rejected" || newStatus === "suspended" ? companyRejectReason.trim() : undefined,
      });
    } else {
      toast.error(`Erreur lors de la mise à jour : ${error.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    setCompaniesData(initialCompaniesData);
  }, [initialCompaniesData]);

  useEffect(() => {
    supabase
      .from("jobs")
      .select("*, companies(name, logo_url), applications(count)")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error("Erreur fetch jobs:", error);
        } else {
          console.log("Jobs data:", data);
          setJobsData(data || []);
        }
      });
  }, []);

  useEffect(() => {
    supabase
      .from("applications")
      .select(
        "*, jobs(title, isLastMinute), companies!company_id(name, logo_url), profiles!candidate_id(firstname, lastname, avatar_url)",
      )
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error("Erreur fetch applications:", error);
        } else {
          setApplicationsData(data || []);
        }
      });
  }, []);

  // Initialise la date de naissance au chargement du profil
  useEffect(() => {
    if (selectedProfile?.birthday) {
      // Si la date est déjà au format YYYY-MM-DD, convertis-la
      let birthday = selectedProfile.birthday;
      if (/^\\d{4}-\\d{2}-\\d{2}$/.test(birthday)) {
        const [year, month, day] = birthday.split("-");
        birthday = `${day}-${month}-${year}`;
      }
      setFormData((prev) => ({
        ...prev,
        birthday,
      }));
    }
  }, [selectedProfile]);

  // Affiche la card commune du profil au chargement
  useEffect(() => {
    if (selectedProfile?.city) {
      setSelectedCommune({
        code: selectedProfile.department_code || selectedProfile.city,
        nom: selectedProfile.city,
        departement: { nom: selectedProfile.department },
        codeDepartement: selectedProfile.department_code,
        region: { nom: selectedProfile.region },
        codeRegion: selectedProfile.region_code,
        centre: {
          coordinates: [selectedProfile.longitude, selectedProfile.latitude],
        },
      });
    }
  }, [selectedProfile]);
  React.useEffect(() => {
    setData(initialData);
  }, [initialData]);
  const _columns = withDndColumn([
    ...dashboardColumns.map((col) =>
      col.accessorKey === "id"
        ? {
            ...col,
            cell: ({ row }) => (
              <div className="flex items-center gap-2">
                <span>{row.original.id}</span>
                <button
                  type="button"
                  className="rounded border bg-gray-100 p-1 hover:bg-gray-200"
                  onClick={() => {
                    navigator.clipboard.writeText(row.original.id);
                    toast.success("ID copié dans le presse-papier");
                  }}
                  title="Copier l'ID"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            ),
          }
        : col.accessorKey === "gender"
          ? {
              ...col,
              cell: ({ row }) => {
                const gender = row.original.gender;
                if (gender === "male") {
                  return (
                    <Badge
                      variant="outline"
                      className="flex items-center gap-1 border-blue-300 px-2 py-1 text-blue-700"
                    >
                      <Mars className="h-4 w-4 text-blue-500" />
                      Homme
                    </Badge>
                  );
                }
                if (gender === "female") {
                  return (
                    <Badge
                      variant="outline"
                      className="flex items-center gap-1 border-pink-300 px-2 py-1 text-pink-700"
                    >
                      <Venus className="h-4 w-4 text-pink-500" />
                      Femme
                    </Badge>
                  );
                }
                return null;
              },
            }
          : col,
    ),
  ]);
  const _handleRowClick = (row) => {
    console.log("Row clicked:", row.original);
    setSelectedProfile(row.original);
    setFormData(row.original);
  };

  const _handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  /** Enregistre uniquement les champs modifiés (et la commune si elle a changé). */
  const handleConfirm = async () => {
    const { id, newLanguage: _l, newLicense: _n, ...rest } = formData;
    let updatePayload = Object.keys(rest).reduce((acc, key) => {
      if (rest[key] !== selectedProfile[key]) acc[key] = rest[key];
      return acc;
    }, {});
    const communeChanged =
      selectedCommune &&
      (selectedCommune.nom !== selectedProfile.city ||
        selectedCommune.codeDepartement !== selectedProfile.department_code);
    if (communeChanged) {
      updatePayload = {
        ...updatePayload,
        city: selectedCommune.nom,
        department: selectedCommune.departement?.nom || selectedCommune.codeDepartement,
        region: selectedCommune.region?.nom || selectedCommune.codeRegion,
        latitude: selectedCommune.centre?.coordinates?.[1],
        longitude: selectedCommune.centre?.coordinates?.[0],
        department_code: selectedCommune.codeDepartement,
        region_code: selectedCommune.codeRegion,
      };
    }
    if (Object.keys(updatePayload).length === 0) {
      setSheetOpen(false);
      return;
    }
    try {
      const { data: updateData, error } = await supabase.from("profiles").update(updatePayload).eq("id", id).select();
      if (error || !updateData || updateData.length === 0) {
        toast.error(`Erreur lors de la mise à jour du profil : ${error?.message || "Aucune modification enregistrée"}`);
        return;
      }
      toast.success("Profil mis à jour");
      setData((prev) => prev.map((item) => (item.id === id ? { ...item, ...updatePayload } : item)));
      setSheetOpen(false);
    } catch (e) {
      console.error("Exception update:", e);
      toast.error("Erreur inattendue lors de la mise à jour.");
    }
  };

  const [sheetOpen, setSheetOpen] = useState(false);

  React.useEffect(() => {
    function handleOpenProfileDrawer(e) {
      setSelectedProfile(e.detail);
      setFormData(e.detail);
      setCommuneResults([]);
      setSheetOpen(true);
    }
    window.addEventListener("openProfileDrawer", handleOpenProfileDrawer);
    return () => {
      window.removeEventListener("openProfileDrawer", handleOpenProfileDrawer);
    };
  }, []);

  return (
    <>
      <UsersBrowser
        profiles={data ?? []}
        companies={companiesData ?? []}
        proDocs={proDocs}
        tab={tab}
        pendingOnly={pendingOnly}
        onPendingOnlyChange={setPendingOnly}
        onProfilesChange={setData}
        onCompaniesChange={setCompaniesData}
        onProDocsChange={refreshProDocs}
      />
      <ProfileEditSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        profile={selectedProfile}
        formData={formData}
        setFormData={setFormData}
        communeResults={communeResults}
        setCommuneResults={setCommuneResults}
        selectedCommune={selectedCommune}
        setSelectedCommune={setSelectedCommune}
        onSave={handleConfirm}
      />
      <CompanyEditSheet
        open={companySheetOpen}
        onOpenChange={setCompanySheetOpen}
        company={selectedCompany}
        formData={formDataCompany}
        setFormData={setFormDataCompany}
        onSave={handleUpdateCompany}
      />
      <Sheet open={jobSheetOpen} onOpenChange={setJobSheetOpen}>
        <SheetContent side="right" className="max-h-screen w-100 overflow-y-auto p-4">
          <SheetHeader>
            <SheetTitle>Modifier l'offre d'emploi</SheetTitle>
          </SheetHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const { error } = await supabase
                .from("jobs")
                .update({
                  title: jobFormData.title,
                })
                .eq("id", selectedJob.id);
              if (error) {
                toast.error(`Erreur : ${error.message}`);
              } else {
                toast.success("Offre mise à jour !");
                setJobsData((prev) => prev.map((j) => (j.id === selectedJob.id ? { ...j, ...jobFormData } : j)));
                setJobSheetOpen(false);
              }
            }}
            className="mt-4 space-y-4"
          >
            <div>
              <label className="mb-1 block font-medium text-sm">Titre</label>
              <input
                name="title"
                value={jobFormData.title ?? ""}
                onChange={(e) =>
                  setJobFormData((prev) => ({
                    ...prev,
                    title: e.target.value,
                  }))
                }
                className="w-full rounded border px-2 py-1"
              />
            </div>
            <Button type="submit" className="mt-4 w-full">
              Mettre à jour
            </Button>
          </form>
        </SheetContent>
      </Sheet>
      <Dialog open={jobStatusDialogOpen} onOpenChange={setJobStatusDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier le statut de l'offre</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex justify-center gap-2">
              {[
                {
                  value: "draft",
                  dot: "bg-yellow-400",
                  label: "Brouillon",
                },
                {
                  value: "published",
                  dot: "bg-green-500",
                  label: "Publié",
                },
                {
                  value: "archived",
                  dot: "bg-red-500",
                  label: "Archivé",
                },
              ].map(({ value, dot, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`focus:outline-none ${newJobStatus === value ? "rounded-full ring-2 ring-primary" : ""}`}
                  onClick={() => setNewJobStatus(value)}
                >
                  <Badge variant="outline" className="flex cursor-pointer items-center gap-1.5 px-4 py-2">
                    <span className={`h-1.5 w-1.5 rounded-full ${dot} shrink-0`} />
                    {label}
                  </Badge>
                </button>
              ))}
            </div>
            <Button
              onClick={handleUpdateJobStatus}
              disabled={!newJobStatus || newJobStatus === selectedJob?.status}
              className="w-full"
            >
              Mettre à jour
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={companyDialogOpen} onOpenChange={setCompanyDialogOpen}>
        <ReviewContent
          module="companies"
          icon={Building2}
          title="Statut du compte"
          subtitle={selectedCompany?.name || "Entreprise"}
          onSave={handleUpdateStatus}
          canSave={
            !!newStatus &&
            !((newStatus === "suspended" || newStatus === "rejected") && !companyRejectReason.trim()) &&
            (newStatus !== selectedCompany?.company_status ||
              companyRejectReason.trim() !== (selectedCompany?.reject_message ?? "").trim())
          }
        >
          {selectedCompany && <DocumentRecap groups={companyRecap(selectedCompany)} />}
          <div className="flex flex-col gap-2">
            <DecisionPicker
              value={newStatus}
              onChange={setNewStatus}
              options={COMPANY_DECISIONS}
              current={selectedCompany?.company_status}
            />
            <p className="px-1 text-muted-foreground text-xs">
              {COMPANY_DECISIONS.find((d) => d.key === newStatus)?.description}
            </p>
          </div>
          {(newStatus === "suspended" || newStatus === "rejected") && (
            <ReasonField
              label={newStatus === "rejected" ? "Motif du refus" : "Motif de la suspension"}
              value={companyRejectReason}
              onChange={setCompanyRejectReason}
              placeholder={
                newStatus === "rejected" ? "Expliquer la raison du refus…" : "Expliquer la raison de la suspension…"
              }
              required
            />
          )}
        </ReviewContent>
      </Dialog>
      <Dialog open={kbisDialogOpen} onOpenChange={setKbisDialogOpen}>
        <ReviewContent
          module="companies"
          icon={Landmark}
          title="K-BIS"
          subtitle={selectedCompany?.name || "Entreprise"}
          onSave={handleUpdateKbisStatus}
          canSave={
            (newKbisStatus !== "rejected" || !!reviewReason.trim()) &&
            (reviewCanSave(newKbisStatus, selectedCompany?.kbis_verification_status) ||
              (!!newKbisStatus && newSiret !== (selectedCompany?.siret || "")))
          }
          size={fileKind(selectedCompany?.kbis_url) === "pdf" ? "lg" : "md"}
        >
          <DocumentPreview
            url={signedKbisUrl}
            kind={fileKind(selectedCompany?.kbis_url)}
            loading={kbisUrlLoading}
            caption="Extrait K-BIS"
            empty={selectedCompany?.kbis_url ? "K-BIS inaccessible" : "Aucun K-BIS envoyé"}
          />
          <ReviewField label="SIRET" htmlFor="company-siret" hint="14 chiffres, à comparer avec le K-BIS.">
            <input
              id="company-siret"
              name="siret"
              inputMode="numeric"
              autoComplete="off"
              value={formatSiret(newSiret)}
              onChange={(e) => setNewSiret(e.target.value.replace(/\D/g, ""))}
              maxLength={17}
              className={`${reviewInputClass} font-mono tracking-wide`}
            />
          </ReviewField>
          <DecisionPicker
            value={newKbisStatus}
            onChange={setNewKbisStatus}
            options={documentDecisions()}
            current={selectedCompany?.kbis_verification_status}
          />
          {newKbisStatus === "rejected" && (
            <ReasonField
              label="Motif du refus"
              value={reviewReason}
              onChange={setReviewReason}
              placeholder="Expliquer ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
              required
            />
          )}
        </ReviewContent>
      </Dialog>
      <Dialog open={signatureDialogOpen} onOpenChange={setSignatureDialogOpen}>
        <ReviewContent
          icon={Signature}
          title="Signature"
          subtitle={
            [selectedSignatureProfile?.firstname, selectedSignatureProfile?.lastname].filter(Boolean).join(" ") ||
            selectedSignatureProfile?.email ||
            "Candidat"
          }
          onSave={handleUpdateSignatureStatus}
          canSave={reviewCanSave(newSignatureStatus, selectedSignatureProfile?.signature_status)}
        >
          <DocumentPreview
            url={signatureSrc}
            kind="image"
            paper
            caption="Signature électronique"
            empty="Aucune signature envoyée"
          />
          <DecisionPicker
            value={newSignatureStatus}
            onChange={setNewSignatureStatus}
            options={documentDecisions({ feminine: true })}
            current={selectedSignatureProfile?.signature_status}
          />
          {newSignatureStatus === "rejected" && (
            <ReasonField
              label="Motif du refus"
              value={reviewReason}
              onChange={setReviewReason}
              placeholder="Expliquer ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
              required
            />
          )}
        </ReviewContent>
      </Dialog>
      <Dialog open={companySignatureDialogOpen} onOpenChange={setCompanySignatureDialogOpen}>
        <ReviewContent
          module="companies"
          icon={Signature}
          title="Signature de l'entreprise"
          subtitle={selectedCompanySignature?.name || "Entreprise"}
          onSave={handleUpdateCompanySignatureStatus}
          canSave={reviewCanSave(newCompanySignatureStatus, selectedCompanySignature?.signature_status)}
        >
          <DocumentPreview
            url={companySignatureSrc}
            kind="image"
            paper
            caption="Signature électronique"
            empty="Aucune signature envoyée"
          />
          <DecisionPicker
            value={newCompanySignatureStatus}
            onChange={setNewCompanySignatureStatus}
            options={documentDecisions({ feminine: true })}
            current={selectedCompanySignature?.signature_status}
          />
          {newCompanySignatureStatus === "rejected" && (
            <ReasonField
              label="Motif du refus"
              value={reviewReason}
              onChange={setReviewReason}
              placeholder="Expliquer ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
              required
            />
          )}
        </ReviewContent>
      </Dialog>
      <Dialog open={companyStampDialogOpen} onOpenChange={setCompanyStampDialogOpen}>
        <ReviewContent
          module="companies"
          icon={Stamp}
          title="Tampon de l'entreprise"
          subtitle={selectedCompanyStamp?.name || "Entreprise"}
          onSave={handleUpdateCompanyStampStatus}
          canSave={reviewCanSave(newCompanyStampStatus, selectedCompanyStamp?.stamp_status)}
        >
          <DocumentPreview url={companyStampSrc} kind="image" paper caption="Tampon" empty="Aucun tampon envoyé" />
          <DecisionPicker
            value={newCompanyStampStatus}
            onChange={setNewCompanyStampStatus}
            options={documentDecisions()}
            current={selectedCompanyStamp?.stamp_status}
          />
          {newCompanyStampStatus === "rejected" && (
            <ReasonField
              label="Motif du refus"
              value={reviewReason}
              onChange={setReviewReason}
              placeholder="Expliquer ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
              required
            />
          )}
        </ReviewContent>
      </Dialog>
    </>
  );
}
