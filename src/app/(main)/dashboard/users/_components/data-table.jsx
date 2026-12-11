"use client";
"use no memo";

import * as React from "react";
import { useEffect, useState } from "react";

import { Building2, Copy, Landmark, Mars, Pencil, Signature, Stamp, Venus, Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { DataTableColumnHeader } from "../../../../../components/data-table/data-table-column-header";
import { withDndColumn } from "../../../../../components/data-table/table-utils";
import { dashboardColumns } from "./columns";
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

import { toast } from "sonner";

import { AvatarUpload } from "@/components/avatar-upload";
import { fetchPendingProDocuments } from "@/lib/admin/pending";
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
    accessorKey: "is_archived",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Archivé" />,
    cell: ({ row }) => {
      const archived = row.original.is_archived;
      return archived ? (
        <Badge variant="outline" className="flex w-fit items-center gap-1.5">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
          Archivé
        </Badge>
      ) : (
        <Badge variant="outline" className="flex w-fit items-center gap-1.5">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-green-500" />
          Publié
        </Badge>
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
      title: "Votre KBIS n'a pas pu être validé",
      body: "Votre KBIS n'a pas pu être accepté. Veuillez le corriger et le soumettre à nouveau depuis l'application.",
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
}) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !recipientId) return;

  const statusMessages = {
    verified: {
      title: `Votre ${documentLabel} a été validé`,
      body: `Votre ${documentLabel} a été vérifié et validé par notre équipe.`,
    },
    rejected: {
      title: `Votre ${documentLabel} n'a pas pu être validé`,
      body: `Votre ${documentLabel} n'a pas pu être accepté. Veuillez le corriger et le soumettre à nouveau.`,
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
          status: newStatus,
          reason: rejectReason || undefined,
        },
      });
    } catch (err) {
      console.error("[sendDocumentNotification] Erreur envoi email:", err);
    }
  }
}

export function DataTable({ data: initialData, companies: initialCompaniesData }) {
  const [data, setData] = React.useState(initialData);
  const [companiesData, setCompaniesData] = React.useState(initialCompaniesData);
  // Onglet et filtre « En attente » (initialisables par l'URL : ?onglet=entreprises&filtre=en-attente)
  const [tab, setTab] = useState("profiles");
  const [pendingOnly, setPendingOnly] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("onglet") === "entreprises") setTab("companies");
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
  const [showConfirm, setShowConfirm] = useState(false);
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
  const [signedSignatureUrl, setSignedSignatureUrl] = useState("");

  const [companySignatureDialogOpen, setCompanySignatureDialogOpen] = useState(false);
  const [selectedCompanySignature, setSelectedCompanySignature] = useState(null);
  const [newCompanySignatureStatus, setNewCompanySignatureStatus] = useState("");

  const [companyStampDialogOpen, setCompanyStampDialogOpen] = useState(false);
  const [selectedCompanyStamp, setSelectedCompanyStamp] = useState(null);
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
        is_archived: e.detail.is_archived ?? false,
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

  function handleChangeCompany(e) {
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
      setKbisDialogOpen(true);
    }
    window.addEventListener("openKbisStatusDialog", handleOpenKbisStatusDialog);
    return () => {
      window.removeEventListener("openKbisStatusDialog", handleOpenKbisStatusDialog);
    };
  }, []);

  useEffect(() => {
    function handleOpenCompanySignatureDialog(e) {
      setSelectedCompanySignature(e.detail);
      setNewCompanySignatureStatus(e.detail.signature_status || "");
      setCompanySignatureDialogOpen(true);
    }
    window.addEventListener("openCompanySignatureDialog", handleOpenCompanySignatureDialog);
    return () => window.removeEventListener("openCompanySignatureDialog", handleOpenCompanySignatureDialog);
  }, []);

  async function handleUpdateCompanySignatureStatus() {
    const { error } = await supabase
      .from("companies")
      .update({ signature_status: newCompanySignatureStatus })
      .eq("id", selectedCompanySignature.id);
    if (!error) {
      toast.success("Statut de signature mis à jour !");
      setCompanySignatureDialogOpen(false);
      setCompaniesData((prev) =>
        prev.map((c) =>
          c.id === selectedCompanySignature.id ? { ...c, signature_status: newCompanySignatureStatus } : c,
        ),
      );
      await sendDocumentNotification({
        recipientId: selectedCompanySignature.id,
        recipientEmail: selectedCompanySignature.email,
        recipientName: selectedCompanySignature.name || "votre entreprise",
        documentLabel: "Signature électronique",
        notifType: "document_status_update",
        entityType: "signature_review",
        entityId: selectedCompanySignature.id,
        newStatus: newCompanySignatureStatus,
      });
    } else {
      toast.error(`Erreur : ${error?.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    function handleOpenCompanyStampDialog(e) {
      setSelectedCompanyStamp(e.detail);
      setNewCompanyStampStatus(e.detail.stamp_status || "");
      setCompanyStampDialogOpen(true);
    }
    window.addEventListener("openCompanyStampDialog", handleOpenCompanyStampDialog);
    return () => window.removeEventListener("openCompanyStampDialog", handleOpenCompanyStampDialog);
  }, []);

  async function handleUpdateCompanyStampStatus() {
    const { error } = await supabase
      .from("companies")
      .update({ stamp_status: newCompanyStampStatus })
      .eq("id", selectedCompanyStamp.id);
    if (!error) {
      toast.success("Statut du tampon mis à jour !");
      setCompanyStampDialogOpen(false);
      setCompaniesData((prev) =>
        prev.map((c) => (c.id === selectedCompanyStamp.id ? { ...c, stamp_status: newCompanyStampStatus } : c)),
      );
      await sendDocumentNotification({
        recipientId: selectedCompanyStamp.id,
        recipientEmail: selectedCompanyStamp.email,
        recipientName: selectedCompanyStamp.name || "votre entreprise",
        documentLabel: "Tampon de l'entreprise",
        notifType: "document_status_update",
        entityType: "stamp_review",
        entityId: selectedCompanyStamp.id,
        newStatus: newCompanyStampStatus,
      });
    } else {
      toast.error(`Erreur : ${error?.message || "Inconnue"}`);
    }
  }

  useEffect(() => {
    function handleOpenSignatureDialog(e) {
      setSelectedSignatureProfile(e.detail);
      setNewSignatureStatus(e.detail.signature_status || "");
      // signature_url est une URL publique complète, pas besoin de signed URL
      setSignedSignatureUrl(e.detail.signature_url || "");
      setSignatureDialogOpen(true);
    }
    window.addEventListener("openSignatureDialog", handleOpenSignatureDialog);
    return () => window.removeEventListener("openSignatureDialog", handleOpenSignatureDialog);
  }, []);

  async function handleUpdateSignatureStatus() {
    const { error } = await supabase
      .from("profiles")
      .update({ signature_status: newSignatureStatus })
      .eq("id", selectedSignatureProfile.id);
    if (!error) {
      toast.success("Statut de signature mis à jour !");
      setSignatureDialogOpen(false);
      setData((prev) =>
        prev.map((p) => (p.id === selectedSignatureProfile.id ? { ...p, signature_status: newSignatureStatus } : p)),
      );
      await sendDocumentNotification({
        recipientId: selectedSignatureProfile.id,
        recipientEmail: selectedSignatureProfile.email,
        recipientName: selectedSignatureProfile.first_name || selectedSignatureProfile.email || "Candidat",
        documentLabel: "Signature électronique",
        notifType: "document_status_update",
        entityType: "signature_review",
        entityId: selectedSignatureProfile.id,
        newStatus: newSignatureStatus,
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
      await sendKbisStatusNotification({
        company: selectedCompany,
        newStatus: newKbisStatus,
        rejectReason: newKbisStatus === "rejected" ? undefined : undefined,
      });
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

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSave = () => {
    setShowConfirm(true);
  };

  const handleConfirm = async () => {
    // Affiche le JWT utilisé pour l'update
    const session = await supabase.auth.getSession();
    const jwt = session?.data?.session?.access_token;
    console.log("JWT utilisé pour l'update:", jwt);
    try {
      // On retire l'id, newLanguage et newLicense du payload
      const { id, newLanguage, newLicense, ...rest } = formData;
      // On compare avec selectedProfile pour ne garder que les champs modifiés
      let updatePayload = Object.keys(rest).reduce((acc, key) => {
        if (rest[key] !== selectedProfile[key]) {
          acc[key] = rest[key];
        }
        return acc;
      }, {});
      console.log("Payload envoyé à Supabase:", updatePayload, "pour le profil ID:", id);
      if (Object.keys(updatePayload).length === 0) {
        toast.info("Aucune modification détectée.");
        setShowConfirm(false);
        setSelectedProfile(null);
        return;
      }
      if (selectedCommune) {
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
      const { data: updateData, error } = await supabase.from("profiles").update(updatePayload).eq("id", id).select();
      console.log("Résultat update Supabase:", { updateData, error });
      if (error || !updateData || updateData.length === 0) {
        toast.error(`Erreur lors de la mise à jour du profil : ${error?.message || "Aucune modification enregistrée"}`);
      } else {
        toast.success("Profil mis à jour avec succès !");
        setData((prev) => prev.map((item) => (item.id === id ? { ...item, ...updatePayload } : item)));
      }
    } catch (e) {
      console.error("Exception update:", e);
      toast.error("Erreur inattendue lors de la mise à jour.");
    }
    setShowConfirm(false);
    setSelectedProfile(null);
  };

  const [sheetOpen, setSheetOpen] = useState(false);

  React.useEffect(() => {
    function handleOpenProfileDrawer(e) {
      setSelectedProfile(e.detail);
      setFormData(e.detail);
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
        onTabChange={setTab}
        pendingOnly={pendingOnly}
        onPendingOnlyChange={setPendingOnly}
        onProfilesChange={setData}
        onProDocsChange={refreshProDocs}
      />
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="max-h-screen w-100 overflow-y-auto p-4">
          {!!selectedProfile && (
            <>
              <SheetHeader>
                <SheetTitle>Profil candidat</SheetTitle>
              </SheetHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSave();
                }}
              >
                <div className="space-y-3">
                  {/* AvatarUpload au-dessus du formulaire */}
                  <div className="mb-4 flex justify-center">
                    <AvatarUpload
                      avatarUrl={formData.avatar_url}
                      onChange={(file) => {
                        // Ici, tu peux gérer l'upload vers Supabase et mettre à jour formData.avatar_url
                        toast.info(`Image sélectionnée : ${file.name}`);
                        // Exemple : setFormData({ ...formData, avatar_url: URL.createObjectURL(file) });
                      }}
                      size={96}
                    />
                  </div>
                  {/* Champs explicitement listés et ordonnés */}
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Prénom</label>
                    <input
                      name="firstname"
                      value={formData.firstname || ""}
                      onChange={handleChange}
                      className="w-full rounded border px-2 py-1"
                    />
                  </div>
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Nom</label>
                    <input
                      name="lastname"
                      value={formData.lastname || ""}
                      onChange={handleChange}
                      className="w-full rounded border px-2 py-1"
                    />
                  </div>
                  {/* <div className='mb-4'>
										<label className='block text-sm font-medium mb-1'>
											Date de naissance
										</label>
										<DatePicker
											value={
												formData.birthday &&
												/^\d{4}-\d{2}-\d{2}$/.test(
													formData.birthday,
												)
													? new Date(
															formData.birthday,
														)
													: formData.birthday &&
														  /^\d{2}-\d{2}-\d{4}$/.test(
																formData.birthday,
														  )
														? new Date(
																formData.birthday
																	.split("-")
																	.reverse()
																	.join("/"),
															)
														: null
											}
											onChange={(date) => {
												if (date) {
													const day = String(
														date.getDate(),
													).padStart(2, "0");
													const month = String(
														date.getMonth() + 1,
													).padStart(2, "0");
													const year =
														date.getFullYear();
													setFormData({
														...formData,
														birthday: `${year}-${month}-${day}`,
													});
												} else {
													setFormData({
														...formData,
														birthday: "",
													});
												}
											}}
											format='YYYY-MM-DD'
											className='w-full'
										/>
									</div> */}
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Genre</label>
                    <Select
                      value={formData.gender === "male" ? "male" : formData.gender === "female" ? "female" : ""}
                      onValueChange={(value) =>
                        setFormData({
                          ...formData,
                          gender: value,
                        })
                      }
                    >
                      <SelectTrigger className="w-full rounded border px-2 py-1">
                        <SelectValue placeholder="Sélectionner le genre">
                          {formData.gender === "male"
                            ? "Homme"
                            : formData.gender === "female"
                              ? "Femme"
                              : "Sélectionner le genre"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">Homme</SelectItem>
                        <SelectItem value="female">Femme</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Code postal</label>
                    <input
                      name="postcode"
                      value={formData.postcode || ""}
                      onChange={async (e) => {
                        handleChange(e);
                        const codePostal = e.target.value;
                        if (/^\d{5}$/.test(codePostal)) {
                          try {
                            const res = await fetch(
                              `https://geo.api.gouv.fr/communes?codePostal=${codePostal}&fields=nom,code,codeDepartement,codeRegion,region,departement,centre`,
                            );
                            const data = await res.json();
                            setCommuneResults(data);
                            setSelectedCommune(null);
                          } catch (_err) {
                            setCommuneResults([]);
                            setSelectedCommune(null);
                          }
                        } else {
                          setCommuneResults([]);
                          setSelectedCommune(null);
                        }
                      }}
                      className="w-full rounded border px-2 py-1"
                    />
                    {formData.postcode && (
                      <div className="mt-2">
                        {/* Affiche la card du profil sélectionné si aucun résultat API */}
                        {communeResults.length === 0 && selectedCommune ? (
                          <Card
                            key={selectedCommune.code || selectedCommune.nom}
                            className={`mb-2 border border-blue-500 bg-blue-50 p-3`}
                          >
                            <div className="font-bold">{selectedCommune.nom}</div>
                            <div className="text-gray-600 text-xs">
                              Département : {selectedCommune.departement?.nom || selectedCommune.codeDepartement}
                            </div>
                            <div className="text-gray-600 text-xs">
                              Région : {selectedCommune.region?.nom || selectedCommune.codeRegion}
                            </div>
                            {/* <div className='text-xs text-gray-600'>
															Latitude :{" "}
															{selectedCommune
																.centre
																?.coordinates?.[1] ||
																"-"}
														</div>
														<div className='text-xs text-gray-600'>
															Longitude :{" "}
															{selectedCommune
																.centre
																?.coordinates?.[0] ||
																"-"}
														</div> */}
                            <div className="text-gray-600 text-xs">
                              Code département : {selectedCommune.codeDepartement}
                            </div>
                            <div className="text-gray-600 text-xs">Code région : {selectedCommune.codeRegion}</div>
                          </Card>
                        ) : null}
                        {/* Affiche les résultats de l'API si présents */}
                        {communeResults.length > 0
                          ? communeResults.map((commune) => (
                              <Card
                                key={commune.code}
                                className={`mb-2 cursor-pointer border p-3 ${selectedCommune?.code === commune.code ? "border-blue-500 bg-blue-50" : ""}`}
                                onClick={() => setSelectedCommune(commune)}
                              >
                                <div className="font-bold">{commune.nom}</div>
                                <div className="text-gray-600 text-xs">
                                  Département : {commune.departement?.nom || commune.codeDepartement}
                                </div>
                                <div className="text-gray-600 text-xs">
                                  Région : {commune.region?.nom || commune.codeRegion}
                                </div>
                                {/* <div className='text-xs text-gray-600'>
																		Latitude
																		:{" "}
																		{commune
																			.centre
																			?.coordinates?.[1] ||
																			"-"}
																	</div>
																	<div className='text-xs text-gray-600'>
																		Longitude
																		:{" "}
																		{commune
																			.centre
																			?.coordinates?.[0] ||
																			"-"}
																	</div> */}
                                <div className="text-gray-600 text-xs">
                                  Code département : {commune.codeDepartement}
                                </div>
                                <div className="text-gray-600 text-xs">Code région : {commune.codeRegion}</div>
                              </Card>
                            ))
                          : null}
                      </div>
                    )}
                  </div>
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Email</label>
                    <input
                      name="email"
                      value={formData.email || ""}
                      onChange={handleChange}
                      className="w-full rounded border px-2 py-1"
                    />
                  </div>
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Ancien militaire</label>
                    <Switch
                      checked={Boolean(formData.former_soldier)}
                      onCheckedChange={(checked) =>
                        setFormData({
                          ...formData,
                          former_soldier: checked,
                        })
                      }
                      className="ml-2"
                    />
                  </div>
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Permis de conduire</label>
                    <div className="mb-2 flex flex-wrap gap-2">
                      {(formData.driving_licenses
                        ? formData.driving_licenses
                            .split(",")
                            .map((l) => l.trim())
                            .filter((l) => l)
                        : []
                      ).map((license, idx) => (
                        <span
                          key={license + idx}
                          className="inline-flex items-center rounded border border-gray-300 bg-gray-100 px-2 py-1 text-xs"
                        >
                          {license}
                          <button
                            type="button"
                            className="ml-1 text-gray-500 hover:text-red-500"
                            onClick={() => {
                              const licenses = (formData.driving_licenses || "")
                                .split(",")
                                .map((l) => l.trim())
                                .filter((l) => l);
                              licenses.splice(idx, 1);
                              setFormData({
                                ...formData,
                                driving_licenses: licenses.join(", "),
                              });
                            }}
                            aria-label={`Supprimer ${license}`}
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-3 w-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M6 18L18 6M6 6l12 12"
                              />
                            </svg>
                          </button>
                        </span>
                      ))}
                    </div>
                    <Select
                      value={formData.newLicense || ""}
                      onValueChange={(value) => {
                        if (
                          value &&
                          !(formData.driving_licenses || "")
                            .split(",")
                            .map((l) => l.trim())
                            .includes(value)
                        ) {
                          const licenses = (formData.driving_licenses || "")
                            .split(",")
                            .map((l) => l.trim())
                            .filter((l) => l);
                          licenses.push(value);
                          setFormData({
                            ...formData,
                            driving_licenses: licenses.join(", "),
                            newLicense: "",
                          });
                        }
                      }}
                    >
                      <SelectTrigger className="w-full rounded border px-2 py-1">
                        <SelectValue placeholder="Ajouter un permis" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AM">AM</SelectItem>
                        <SelectItem value="A1">A1</SelectItem>
                        <SelectItem value="A2">A2</SelectItem>
                        <SelectItem value="A">A</SelectItem>
                        <SelectItem value="B">B</SelectItem>
                        <SelectItem value="BE">BE</SelectItem>
                        <SelectItem value="B1">B1</SelectItem>
                        <SelectItem value="C1">C1</SelectItem>
                        <SelectItem value="C1E">C1E</SelectItem>
                        <SelectItem value="C">C</SelectItem>
                        <SelectItem value="CE">CE</SelectItem>
                        <SelectItem value="D1">D1</SelectItem>
                        <SelectItem value="D1E">D1E</SelectItem>
                        <SelectItem value="D">D</SelectItem>
                        <SelectItem value="DE">DE</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="mb-4">
                    <label className="mb-1 block font-medium text-sm">Langues</label>
                    <div className="mb-2 flex flex-wrap gap-2">
                      {(formData.languages
                        ? formData.languages
                            .split(",")
                            .map((l) => l.trim())
                            .filter((l) => l)
                        : []
                      ).map((lang, idx) => (
                        <span
                          key={lang + idx}
                          className="inline-flex items-center rounded border border-gray-300 bg-gray-100 px-2 py-1 text-xs"
                        >
                          {lang}
                          <button
                            type="button"
                            className="ml-1 text-gray-500 hover:text-red-500"
                            onClick={() => {
                              const langs = (formData.languages || "")
                                .split(",")
                                .map((l) => l.trim())
                                .filter((l) => l);
                              langs.splice(idx, 1);
                              setFormData({
                                ...formData,
                                languages: langs.join(", "),
                              });
                            }}
                            aria-label={`Supprimer ${lang}`}
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-3 w-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M6 18L18 6M6 6l12 12"
                              />
                            </svg>
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Ajouter une langue"
                        className="flex-1 rounded border px-2 py-1"
                        value={formData.newLanguage || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            newLanguage: e.target.value,
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && formData.newLanguage?.trim()) {
                            const langs = (formData.languages || "")
                              .split(",")
                              .map((l) => l.trim())
                              .filter((l) => l);
                            if (!langs.includes(formData.newLanguage.trim())) {
                              langs.push(formData.newLanguage.trim());
                              setFormData({
                                ...formData,
                                languages: langs.join(", "),
                                newLanguage: "",
                              });
                            }
                          }
                        }}
                      />
                      <Button
                        type="button"
                        onClick={() => {
                          if (formData.newLanguage?.trim()) {
                            const langs = (formData.languages || "")
                              .split(",")
                              .map((l) => l.trim())
                              .filter((l) => l);
                            if (!langs.includes(formData.newLanguage.trim())) {
                              langs.push(formData.newLanguage.trim());
                              setFormData({
                                ...formData,
                                languages: langs.join(", "),
                                newLanguage: "",
                              });
                            }
                          }
                        }}
                      >
                        Ajouter
                      </Button>
                    </div>
                  </div>
                  <div className="mb-4 flex gap-4">
                    <div className="w-1/2">
                      <label className="mb-1 block font-medium text-sm">Taille</label>
                      <input
                        name="height"
                        value={formData.height || ""}
                        onChange={handleChange}
                        className="w-full rounded border px-2 py-1"
                      />
                    </div>
                    <div className="w-1/2">
                      <label className="mb-1 block font-medium text-sm">Poids</label>
                      <input
                        name="weight"
                        value={formData.weight || ""}
                        onChange={handleChange}
                        className="w-full rounded border px-2 py-1"
                      />
                    </div>
                  </div>
                </div>
                <Button type="submit" className="mt-4 w-full">
                  Enregistrer
                </Button>
              </form>
            </>
          )}
        </SheetContent>
      </Sheet>
      <Sheet open={companySheetOpen} onOpenChange={setCompanySheetOpen}>
        <SheetContent side="right" className="max-h-screen w-100 overflow-y-auto p-4">
          <SheetHeader>
            <SheetTitle>Modifier l'entreprise</SheetTitle>
          </SheetHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUpdateCompany();
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1 block font-medium text-sm">Nom</label>
              <input
                name="name"
                value={formDataCompany.name}
                onChange={handleChangeCompany}
                className="w-full rounded border px-2 py-1"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-sm">Email</label>
              <input
                name="email"
                value={formDataCompany.email}
                onChange={handleChangeCompany}
                className="w-full rounded border px-2 py-1"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-sm">Stripe Customer ID</label>
              <input
                name="stripe_customer_id"
                value={formDataCompany.stripe_customer_id}
                readOnly
                className="w-full rounded border bg-gray-100 px-2 py-1"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-sm">Description</label>
              <textarea
                name="description"
                value={formDataCompany.description}
                onChange={handleChangeCompany}
                className="min-h-20 w-full rounded border px-2 py-1"
              />
            </div>
            <Button type="submit" className="mt-4 w-full">
              Mettre à jour
            </Button>
          </form>
        </SheetContent>
      </Sheet>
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
                  is_archived: jobFormData.is_archived,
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
            <div className="flex items-center justify-between">
              <Label htmlFor="job-is-archived" className="font-medium text-sm">
                Archivé
              </Label>
              <Switch
                id="job-is-archived"
                checked={jobFormData.is_archived ?? false}
                onCheckedChange={(checked) =>
                  setJobFormData((prev) => ({
                    ...prev,
                    is_archived: checked,
                  }))
                }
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
          icon={Landmark}
          title="K-BIS"
          subtitle={selectedCompany?.name || "Entreprise"}
          onSave={handleUpdateKbisStatus}
          canSave={
            !(
              (!newKbisStatus || newKbisStatus === selectedCompany?.kbis_verification_status) &&
              newSiret === (selectedCompany?.siret || "")
            )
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
          canSave={!!newSignatureStatus && newSignatureStatus !== selectedSignatureProfile?.signature_status}
        >
          <DocumentPreview
            url={signedSignatureUrl}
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
        </ReviewContent>
      </Dialog>
      <Dialog open={companySignatureDialogOpen} onOpenChange={setCompanySignatureDialogOpen}>
        <ReviewContent
          icon={Signature}
          title="Signature de l'entreprise"
          subtitle={selectedCompanySignature?.name || "Entreprise"}
          onSave={handleUpdateCompanySignatureStatus}
          canSave={
            !!newCompanySignatureStatus && newCompanySignatureStatus !== selectedCompanySignature?.signature_status
          }
        >
          <DocumentPreview
            url={selectedCompanySignature?.signature_url}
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
        </ReviewContent>
      </Dialog>
      <Dialog open={companyStampDialogOpen} onOpenChange={setCompanyStampDialogOpen}>
        <ReviewContent
          icon={Stamp}
          title="Tampon de l'entreprise"
          subtitle={selectedCompanyStamp?.name || "Entreprise"}
          onSave={handleUpdateCompanyStampStatus}
          canSave={!!newCompanyStampStatus && newCompanyStampStatus !== selectedCompanyStamp?.stamp_status}
        >
          <DocumentPreview
            url={selectedCompanyStamp?.stamp_url}
            kind="image"
            paper
            caption="Tampon"
            empty="Aucun tampon envoyé"
          />
          <DecisionPicker
            value={newCompanyStampStatus}
            onChange={setNewCompanyStampStatus}
            options={documentDecisions()}
            current={selectedCompanyStamp?.stamp_status}
          />
        </ReviewContent>
      </Dialog>
      {showConfirm && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40">
          <div className="rounded bg-white p-6 shadow-lg">
            <h3 className="mb-2 font-bold text-lg">Confirmer la modification</h3>
            <p>Voulez-vous vraiment enregistrer les modifications ?</p>
            <div className="mt-4 flex gap-4">
              <Button onClick={handleConfirm}>Oui, enregistrer</Button>
              <Button variant="outline" onClick={() => setShowConfirm(false)}>
                Annuler
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
