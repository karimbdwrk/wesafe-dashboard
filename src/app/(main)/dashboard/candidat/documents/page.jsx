"use client";

import { useCallback, useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import {
  BadgeCheck,
  Briefcase,
  Check,
  Clock,
  Eye,
  FileText,
  IdCard,
  Loader2,
  MoreHorizontal,
  Plus,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CERTIFICATIONS, getCertificationLabel } from "@/constants/certifications";
import { CNAPS_CARDS, getCnapsCardLabel } from "@/constants/cnapscards";
import { DIPLOMAS, getDiplomaLabel } from "@/constants/diplomas";
import { currentCandidateId, DOCUMENT_STATUS, documentStatus, fetchMyDocuments } from "@/lib/candidate/candidate";
import { cnapsAdvice, deleteProDoc, fetchSavedSsn, saveJobCategories } from "@/lib/candidate/documents";
import { HOBO_EMPLOYER_NOTE, hoboInfo, isHoboCertification } from "@/lib/candidate/hobo";
import { getJobDocumentChecklist, getSuggestedJobs } from "@/lib/candidate/job-documents";
import { isSsiapDiploma, renewalTypeLabel, ssiapAdvice } from "@/lib/candidate/ssiap";
import { isSstCertification, sstAdvice } from "@/lib/candidate/sst";
import { openStorageFile } from "@/lib/storage/signed-url";
import { logActivity } from "@/lib/supabase/activity";
import { formatDate } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import {
  EmptyState,
  ListGroup,
  Meter,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusBanner,
  StatusPill,
} from "../../_components/space-ui";
import {
  IdentityDialog,
  JobsDialog,
  ProDocDialog,
  SocialSecurityDialog,
  SstRenewDialog,
} from "./_components/document-dialogs";

const ID_TYPES = {
  national_id: "Carte nationale d'identité",
  passport: "Passeport",
  residence_permit: "Titre de séjour",
};

const SOCIAL_DOC_TYPES = {
  carte_vitale: "Carte Vitale",
  social_security_certificate: "Attestation de droits",
};

/** Bannière de validation du profil (profiles.profile_status). */
function profileBanner(profile) {
  if (profile.profile_status === "verified")
    return {
      tone: "success",
      title: "Profil vérifié",
      message: "Votre dossier a été validé par l'équipe WeSafe. Vous pouvez postuler aux offres.",
    };
  if (profile.profile_status === "rejected")
    return {
      tone: "danger",
      title: "Dossier à corriger",
      message: profile.reject_message || "Un ou plusieurs documents ont été refusés. Renvoyez-les ci-dessous.",
    };
  return {
    tone: "warning",
    title: "Vérification en cours",
    message: "L'équipe WeSafe vérifie vos documents. Vous serez prévenu par email et dans l'app.",
  };
}

/** Libellé d'un document pro : types enregistrés en clé (« surveillance_humaine ») ou en sigle (« SST »). */
const docLabel = (map, fallback, type) => {
  const item = map[String(type ?? "").toLowerCase()];
  return item ? `${item.acronym} · ${item.name}` : fallback(type);
};

/** Motif du refus saisi par l'équipe WeSafe. */
const RejectionNote = ({ reason }) => (
  <p className="text-red-600 text-sm dark:text-red-400">Motif du refus : {reason}</p>
);

/** Couleur et icône d'un document selon son statut. */
const STATUS_TILE = {
  verified: { className: "bg-green-500/10 text-green-600 dark:text-green-400", icon: BadgeCheck },
  pending: { className: "bg-amber-500/10 text-amber-600 dark:text-amber-400", icon: Clock },
  rejected: { className: "bg-red-500/10 text-red-600 dark:text-red-400", icon: XCircle },
  missing: { className: "bg-muted text-muted-foreground", icon: FileText },
  expired: { className: "bg-red-500/10 text-red-600 dark:text-red-400", icon: RotateCw },
};

const DAY = 24 * 60 * 60 * 1000;

/** Échéance : expiré (rouge) ou à moins de 60 jours (ambre), sinon simple date. */
function expiry(date) {
  if (!date) return null;
  const days = Math.ceil((new Date(date).getTime() - Date.now()) / DAY);
  if (days <= 0) return { tone: "danger", text: `Expiré le ${formatDate(date)}` };
  if (days <= 60) return { tone: "warning", text: `Expire le ${formatDate(date)}` };
  return { tone: null, text: `Expire le ${formatDate(date)}` };
}

const ADVICE_TEXT = {
  danger: "text-red-600 dark:text-red-400",
  warning: "text-amber-600 dark:text-amber-400",
  info: "text-primary",
};

const EXPIRY_CLASS = {
  danger: "text-red-600 dark:text-red-400",
  warning: "text-amber-600 dark:text-amber-400",
};

/** Fichier envoyé : pastille cliquable qui ouvre l'aperçu sur la page. */
function FileChip({ url, label }) {
  return (
    <button
      type="button"
      onClick={() => openStorageFile(url, label)}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 py-1.5 pr-3 pl-2.5 font-medium text-[0.8125rem] outline-none transition-[background-color,transform] duration-150 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97] [-webkit-tap-highlight-color:transparent]"
      aria-label={`Voir : ${label}`}
    >
      <Eye className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );
}

/**
 * Carte d'un justificatif d'identité : statut en couleur, fichiers envoyés,
 * puis l'action utile (envoyer, renvoyer, remplacer) ou rien s'il est vérifié.
 */
function IdentityCard({ icon: Icon, title, details, status, files, note, action }) {
  const tile = STATUS_TILE[status] ?? STATUS_TILE.missing;
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs"
    >
      <div className="flex items-start gap-3.5">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tile.className)}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-[1.0625rem] tracking-[-0.01em]">{title}</h3>
          {details && <p className="mt-0.5 text-muted-foreground text-sm">{details}</p>}
          <StatusPill map={DOCUMENT_STATUS} status={status} className="mt-2" />
        </div>
      </div>
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map(([label, url]) => (
            <FileChip key={label} url={url} label={label} />
          ))}
        </div>
      )}
      {note}
      {action && <div className="mt-auto pt-1">{action}</div>}
    </section>
  );
}

/** Action d'une carte d'identité selon son état. */
function CardAction({ status, hasFile, locked, onSend }) {
  if (locked)
    return (
      <p className="flex items-center gap-1.5 text-muted-foreground text-sm">
        <Check className="size-4 text-green-600 dark:text-green-400" aria-hidden="true" />
        Vérifié, rien à renvoyer
      </p>
    );
  const primary = !hasFile || status === "rejected";
  return (
    <Button variant={primary ? "default" : "outline"} className="w-full rounded-full sm:w-auto" onClick={onSend}>
      <Upload className="mr-1.5 size-4" aria-hidden="true" />
      {status === "rejected" ? "Renvoyer" : hasFile ? "Remplacer" : "Envoyer"}
    </Button>
  );
}

/** États d'un document exigé qui demandent une action du candidat. */
const ACTION_STATES = new Set(["missing", "expired", "undated"]);

/** Pastille d'état d'un document exigé : coche, horloge, flèche de renouvellement ou cercle vide. */
function RequirementMark({ state }) {
  const done = state === "ok" || state === "declared";
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full",
        done && "bg-green-500 text-white",
        state === "pending" && "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        state === "missing" && "border-2 border-muted-foreground/30 border-dashed",
        state === "expired" && "bg-red-500/12 text-red-600 dark:text-red-400",
        state === "undated" && "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      )}
      aria-hidden="true"
    >
      {done && <Check className="size-3.5" strokeWidth={3} />}
      {state === "pending" && <Clock className="size-3.5" />}
      {(state === "expired" || state === "undated") && <RotateCw className="size-3.5" strokeWidth={2.5} />}
    </span>
  );
}

/** Un métier : avancement et documents exigés ; un document manquant mène à l'action qui le fournit. */
function JobCard({ job, onMissing }) {
  const total = job.items.length;
  const done = job.items.filter((i) => i.state === "ok" || i.state === "declared").length;
  return (
    <section aria-label={job.label} className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-[0.9375rem] tracking-[-0.005em]">{job.label}</h3>
          {job.name && job.name !== job.label && (
            <p className="mt-0.5 text-muted-foreground text-xs leading-snug">{job.name}</p>
          )}
        </div>
        {total > 0 && (
          <span
            className={cn(
              "shrink-0 font-semibold text-sm tabular-nums",
              done === total ? "text-green-600 dark:text-green-400" : "text-muted-foreground",
            )}
          >
            {done}/{total}
          </span>
        )}
      </div>
      {total === 0 ? (
        <p className="mt-2 text-muted-foreground text-sm">Aucun document exigé.</p>
      ) : (
        <>
          <Meter value={done} max={total} label={`Documents pour ${job.label}`} goal className="mt-3" />
          <ul className="-mx-2 mt-2">
            {job.items.map((item) => {
              const body = (
                <>
                  <RequirementMark state={item.state} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-sm",
                        ACTION_STATES.has(item.state) ? "font-medium" : "text-muted-foreground",
                      )}
                    >
                      {item.label}
                    </span>
                    {item.state === "pending" && (
                      <span className="block text-amber-600 text-xs dark:text-amber-400">En vérification</span>
                    )}
                    {item.note && (
                      <span
                        className={cn(
                          "block text-xs",
                          item.state === "expired"
                            ? "text-red-600 dark:text-red-400"
                            : "text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {item.note}
                      </span>
                    )}
                  </span>
                </>
              );
              return (
                <li key={item.key}>
                  {ACTION_STATES.has(item.state) ? (
                    <button
                      type="button"
                      onClick={() => onMissing(item)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors duration-200 hover:bg-muted/60 focus-visible:bg-muted/70 active:bg-muted active:duration-0 [-webkit-tap-highlight-color:transparent]"
                    >
                      {body}
                      <span className="shrink-0 font-medium text-primary text-xs">
                        {item.key.startsWith("license:")
                          ? "Déclarer"
                          : item.state === "expired"
                            ? "Renouveler"
                            : item.state === "undated"
                              ? "Compléter"
                              : "Ajouter"}
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 px-2 py-2">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

export default function CandidateDocumentsPage() {
  const router = useRouter();
  const [state, setState] = useState(null);
  const [dialog, setDialog] = useState(null); // identity | social | prodoc | jobs
  const [proDocPreset, setProDocPreset] = useState(null); // { category, type } depuis la colonne Métiers
  const [sstDoc, setSstDoc] = useState(null); // SST à renouveler (MAC ajouté sur le même certificat)
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const id = await currentCandidateId();
      const [docs, savedSsn] = await Promise.all([fetchMyDocuments(id), fetchSavedSsn(id)]);
      setState({ id, savedSsn, ...docs });
    } catch (e) {
      console.error("[candidat] documents :", e);
      toast.error("Impossible de charger vos documents.");
      setState({ error: true });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return <PageSkeleton />;
  if (state.error)
    return <EmptyState icon={FileText} title="Documents indisponibles" description="Réessayez dans un instant." />;

  const { id: candidateId, profile, documents, savedSsn } = state;
  const jobIds = profile.job_categories ?? [];

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteProDoc(toDelete);
      logActivity(candidateId, "prodoc_deleted", { category: toDelete._category });
      toast.success("Document retiré de votre dossier.");
      setToDelete(null);
      await load();
    } catch (err) {
      toast.error("Impossible de supprimer ce document.", { description: err?.message });
    } finally {
      setDeleting(false);
    }
  }

  async function addJob(job) {
    try {
      await saveJobCategories(candidateId, [...new Set([...jobIds, job.id])]);
      toast.success("Métier ajouté", { description: `${job.acronym} · ${job.name}` });
      await load();
    } catch (err) {
      toast.error("Impossible d'ajouter ce métier.", { description: err?.message });
    }
  }
  const docs = [
    ...documents.cnaps.map((d) => ({
      ...d,
      _category: "cnaps",
      label: docLabel(CNAPS_CARDS, getCnapsCardLabel, d.type),
      kind: "Carte CNAPS",
    })),
    ...documents.diplomas.map((d) => ({
      ...d,
      _category: "diploma",
      label: docLabel(DIPLOMAS, getDiplomaLabel, d.type),
      kind: "Diplôme",
    })),
    ...documents.certifications.map((d) => ({
      ...d,
      _category: "certification",
      label: docLabel(CERTIFICATIONS, getCertificationLabel, d.type),
      kind: "Certificat",
    })),
  ];
  const checklist = getJobDocumentChecklist(jobIds, docs, profile.driving_licenses);
  const suggestedJobs = getSuggestedJobs(jobIds, docs);
  // Pièce vérifiée et encore valable : plus rien à envoyer
  const idLocked =
    profile.id_verification_status === "verified" &&
    (!profile.id_validity_date || new Date(profile.id_validity_date) > new Date());
  const idHasFile = !!(profile.national_id_front_url || profile.passport_url || profile.residence_permit_front_url);
  const idFiles = [
    ["Recto", profile.national_id_front_url],
    ["Verso", profile.national_id_back_url],
    ["Passeport", profile.passport_url],
    ["Titre de séjour (recto)", profile.residence_permit_front_url],
    ["Titre de séjour (verso)", profile.residence_permit_back_url],
  ].filter(([, url]) => url);

  const idStatus = documentStatus(profile.id_verification_status);
  const idExpiry = expiry(profile.id_validity_date);
  const ssStatus = documentStatus(profile.social_security_verification_status);
  const ssLabel = SOCIAL_DOC_TYPES[profile.social_security_doc_type] ?? "Justificatif";

  function openMissing(item) {
    if (item.key.startsWith("license:")) router.push("/dashboard/candidat/profil/modifier");
    else if (item.state === "expired" || item.state === "undated") {
      // Document déjà envoyé : renouvellement du plus récent du même type
      const [category, code] = item.doc?.types?.length === 1 ? [item.doc.category, item.doc.types[0]] : [];
      const sent = docs
        .filter((d) => d._category === category && String(d.type).toUpperCase() === code && d.status !== "rejected")
        .sort((a, b) => String(b.expires_at ?? "").localeCompare(String(a.expires_at ?? "")));
      if (sent[0]) openRenewal(sent[0]);
      else setDialog("prodoc");
    } else {
      // Un seul document possible : présélectionné ; plusieurs diplômes au choix : catégorie seule
      const types = item.doc?.types ?? [];
      setProDocPreset(item.doc ? { category: item.doc.category, type: types.length === 1 ? types[0] : null } : null);
      setDialog("prodoc");
    }
  }

  /** Envoi d'un document plus récent du même type (carte, diplôme ou certificat périmé). */
  function openRenewal(doc) {
    if (doc._category === "certification" && isSstCertification(doc.type) && doc.status !== "rejected") {
      setSstDoc(doc);
      setDialog("sst");
      return;
    }
    setProDocPreset({ category: doc._category, type: String(doc.type).toUpperCase() });
    setDialog("prodoc");
  }

  function openProDoc() {
    setProDocPreset(null);
    setDialog("prodoc");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mes documents"
        description="Vos justificatifs, leur vérification par l'équipe WeSafe et ce qu'il manque pour vos métiers."
        actions={
          <Button className="rounded-full" onClick={openProDoc}>
            <Plus className="mr-1.5 size-4" aria-hidden="true" />
            Ajouter un document
          </Button>
        }
      />

      {profile.is_beginner ? (
        <StatusBanner
          banner={{
            tone: "info",
            title: "Vous débutez dans la sécurité",
            message:
              "Votre profil est vérifié sans document professionnel. Ajoutez vos cartes et diplômes dès que vous les obtenez.",
          }}
        />
      ) : (
        <StatusBanner banner={profileBanner(profile)} />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-3">
            <SectionTitle>Identité</SectionTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <IdentityCard
                icon={IdCard}
                title="Pièce d'identité"
                details={ID_TYPES[profile.id_type] ?? (profile.id_type || "À envoyer")}
                status={idStatus}
                files={idFiles}
                note={
                  idStatus === "rejected" && profile.id_rejection_reason ? (
                    <RejectionNote reason={profile.id_rejection_reason} />
                  ) : (
                    idExpiry && (
                      <p className={cn("text-sm", EXPIRY_CLASS[idExpiry.tone] ?? "text-muted-foreground")}>
                        {idExpiry.tone === "danger"
                          ? `Expirée le ${formatDate(profile.id_validity_date)} : envoyez une pièce valable.`
                          : idExpiry.tone === "warning"
                            ? `Expire bientôt : valable jusqu'au ${formatDate(profile.id_validity_date)}`
                            : `Valable jusqu'au ${formatDate(profile.id_validity_date)}`}
                      </p>
                    )
                  )
                }
                action={
                  <CardAction
                    status={idStatus}
                    hasFile={idHasFile}
                    locked={idLocked}
                    onSend={() => setDialog("identity")}
                  />
                }
              />
              <IdentityCard
                icon={ShieldCheck}
                title="Sécurité sociale"
                details={profile.social_security_doc_type ? ssLabel : "Carte Vitale ou attestation de droits"}
                status={ssStatus}
                files={profile.social_security_document_url ? [[ssLabel, profile.social_security_document_url]] : []}
                note={
                  ssStatus === "rejected" &&
                  profile.social_security_rejection_reason && (
                    <RejectionNote reason={profile.social_security_rejection_reason} />
                  )
                }
                action={
                  <CardAction
                    status={ssStatus}
                    hasFile={!!profile.social_security_document_url}
                    locked={ssStatus === "verified"}
                    onSend={() => setDialog("social")}
                  />
                }
              />
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                docs.length > 0 && (
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {docs.length} document{docs.length > 1 ? "s" : ""}
                  </span>
                )
              }
            >
              Documents professionnels
            </SectionTitle>
            {docs.length === 0 ? (
              <button
                type="button"
                onClick={openProDoc}
                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 py-10 text-center outline-none transition-[background-color,transform] duration-150 hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.99] [-webkit-tap-highlight-color:transparent]"
              >
                <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Plus className="size-6" aria-hidden="true" />
                </span>
                <span className="font-semibold">Ajouter votre premier document</span>
                <span className="max-w-sm text-muted-foreground text-sm">
                  Carte CNAPS, diplômes, certificats : ils vous ouvrent les offres de vos métiers.
                </span>
              </button>
            ) : (
              <ListGroup>
                {docs.map((d) => {
                  // H0B0 : formation, recyclage seulement conseillé (jamais « Expiré »)
                  const hobo = d._category === "certification" && isHoboCertification(d.type) ? hoboInfo(d) : null;
                  const exp = hobo ? null : expiry(d.expires_at);
                  // Vérifié ou en attente mais périmé : signalé comme expiré
                  const raw = documentStatus(d.status);
                  const status = exp?.tone === "danger" && raw !== "rejected" ? "expired" : raw;
                  const tile = STATUS_TILE[status];
                  const advice =
                    d._category === "diploma" && isSsiapDiploma(d.type)
                      ? ssiapAdvice(d.expires_at, d.ssiap_hours)
                      : d._category === "certification" && isSstCertification(d.type)
                        ? sstAdvice(d.expires_at)
                        : d._category === "cnaps"
                          ? cnapsAdvice(d.expires_at)
                          : hobo?.recycleDue
                            ? { tone: "warning", label: "Recyclage conseillé" }
                            : null;
                  return (
                    <li key={`${d._category}:${d.id}`} className="flex items-center gap-3.5 px-4 py-3.5">
                      <span
                        className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", tile.className)}
                      >
                        <tile.icon className="size-[1.125rem]" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-medium text-[0.9375rem] leading-snug tracking-[-0.005em]">
                          {hobo ? hobo.title : d.label}
                        </p>
                        <p className="mt-0.5 text-muted-foreground text-sm">
                          {[d.kind, d.number && `N° ${d.number}`].filter(Boolean).join(" · ")}
                          {exp && (
                            <span className={cn(EXPIRY_CLASS[exp.tone])}>
                              {" · "}
                              {exp.text}
                            </span>
                          )}
                        </p>
                        {d.renewal_type && d.renewal_date && (
                          <p className="text-muted-foreground text-xs">
                            Dernière attestation : {renewalTypeLabel(d.renewal_type)?.toLowerCase()} du{" "}
                            {formatDate(d.renewal_date)}
                          </p>
                        )}
                        {hobo && (hobo.training || hobo.recycle) && (
                          <p className="text-muted-foreground text-xs">
                            {[hobo.training, hobo.recycle].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        {hobo && <p className="text-muted-foreground text-xs">{HOBO_EMPLOYER_NOTE}</p>}
                        {d._category === "certification" && d.renewal_date && (
                          <p className="text-muted-foreground text-xs">
                            Dernier MAC SST : {formatDate(d.renewal_date)}
                          </p>
                        )}
                        {advice && (
                          <p className={cn("mt-0.5 font-medium text-xs", ADVICE_TEXT[advice.tone])}>{advice.label}</p>
                        )}
                        {d.status === "rejected" && d.rejection_reason && (
                          <p className="mt-0.5 text-red-600 text-xs dark:text-red-400">
                            Motif du refus : {d.rejection_reason}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <StatusPill map={DOCUMENT_STATUS} status={status} />
                          {(status === "expired" || advice?.tone === "warning") && (
                            <button
                              type="button"
                              onClick={() => openRenewal(d)}
                              className="font-medium text-primary text-xs transition-opacity hover:opacity-80 active:opacity-60"
                            >
                              Renouveler
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {d.document_url && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-9 rounded-full"
                            onClick={() => openStorageFile(d.document_url, d.label)}
                            aria-label={`Voir : ${d.label}`}
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Button>
                        )}
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-9 rounded-full"
                              aria-label={`Actions : ${d.label}`}
                            >
                              <MoreHorizontal className="size-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {d._category === "certification" &&
                              isSstCertification(d.type) &&
                              d.status !== "rejected" && (
                                <DropdownMenuItem onClick={() => openRenewal(d)}>
                                  <RotateCw />
                                  Ajouter un MAC SST
                                </DropdownMenuItem>
                              )}
                            <DropdownMenuItem variant="destructive" onClick={() => setToDelete(d)}>
                              <Trash2 />
                              Supprimer
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </li>
                  );
                })}
              </ListGroup>
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-3" aria-label="Mes métiers">
          <SectionTitle
            action={
              <button
                type="button"
                onClick={() => setDialog("jobs")}
                className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
              >
                {jobIds.length ? "Modifier" : "Choisir"}
              </button>
            }
          >
            Mes métiers
          </SectionTitle>
          {checklist.length === 0 ? (
            <button
              type="button"
              onClick={() => setDialog("jobs")}
              className="flex items-start gap-3.5 rounded-2xl border border-border/60 bg-card p-4 text-left shadow-xs outline-none transition-colors duration-200 hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-muted active:duration-0"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Briefcase className="size-[1.125rem]" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-[0.9375rem]">Choisir mes métiers</span>
                <span className="mt-0.5 block text-muted-foreground text-sm leading-relaxed">
                  WeSafe vous indique les documents à fournir pour chacun.
                </span>
              </span>
            </button>
          ) : (
            checklist.map((job) => <JobCard key={job.id} job={job} onMissing={openMissing} />)
          )}
          {suggestedJobs.length > 0 && (
            <div className="rounded-2xl bg-primary/6 p-4 ring-1 ring-primary/15 ring-inset">
              <p className="flex items-center gap-1.5 font-medium text-sm">
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                Vos documents ouvrent aussi
              </p>
              <ul className="mt-3 flex flex-col gap-2">
                {suggestedJobs.map((job) => (
                  <li key={job.id} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{job.acronym}</span>
                      <span className="text-muted-foreground"> · {job.name}</span>
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0 rounded-full bg-card"
                      onClick={() => addJob(job)}
                    >
                      <Plus className="mr-1 size-3.5" aria-hidden="true" />
                      Ajouter
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <IdentityDialog
        open={dialog === "identity"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidateId={candidateId}
        nationality={profile.nationality}
        onDone={load}
      />
      <SocialSecurityDialog
        open={dialog === "social"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidateId={candidateId}
        savedSsn={savedSsn}
        onDone={load}
      />
      <ProDocDialog
        open={dialog === "prodoc"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidateId={candidateId}
        docs={docs}
        initialCategory={proDocPreset?.category}
        initialType={proDocPreset?.type}
        isBeginner={profile.is_beginner}
        onDone={load}
      />
      <SstRenewDialog
        open={dialog === "sst"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidateId={candidateId}
        doc={sstDoc}
        onDone={load}
      />
      <JobsDialog
        open={dialog === "jobs"}
        onOpenChange={(v) => !v && setDialog(null)}
        candidateId={candidateId}
        jobIds={jobIds}
        onDone={load}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce document ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {toDelete?.label} » sera retiré de votre dossier. Les recruteurs ne le verront plus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
              Supprimer
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
