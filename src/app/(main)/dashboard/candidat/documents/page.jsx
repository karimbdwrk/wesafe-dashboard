"use client";

import { useCallback, useEffect, useState } from "react";

import {
  BadgeCheck,
  Briefcase,
  Eye,
  FileText,
  IdCard,
  Loader2,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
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
import { deleteProDoc, fetchSavedSsn, saveJobCategories } from "@/lib/candidate/documents";
import { getJobDocumentChecklist, getSuggestedJobs } from "@/lib/candidate/job-documents";
import { openStorageFile } from "@/lib/storage/signed-url";
import { logActivity } from "@/lib/supabase/activity";
import { toneClass } from "@/lib/training/catalog";
import { formatDate } from "@/lib/training/training";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusBanner,
  StatusPill,
} from "../../_components/space-ui";
import { IdentityDialog, JobsDialog, ProDocDialog, SocialSecurityDialog } from "./_components/document-dialogs";

/** État d'un document exigé par un métier (getJobDocumentChecklist). */
const CHECK_STATUS = Object.fromEntries(
  Object.entries({
    ok: { tone: "success", label: "Vérifié" },
    pending: { tone: "warning", label: "En vérification" },
    missing: { tone: "danger", label: "Manquant" },
    declared: { tone: "success", label: "Déclaré" },
  }).map(([k, v]) => [k, { ...v, className: toneClass(v.tone) }]),
);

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

function ViewButton({ url, label }) {
  if (!url) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      className="shrink-0 rounded-full"
      onClick={() => openStorageFile(url, label.replace(/^(la |le |l')/i, ""))}
      aria-label={`Voir ${label}`}
    >
      <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
      Voir
    </Button>
  );
}

/** Bouton d'envoi d'un document (envoyer la première fois, remplacer ensuite). */
function SendButton({ hasFile, onClick, label }) {
  return (
    <Button size="sm" variant={hasFile ? "ghost" : "default"} className="shrink-0 rounded-full" onClick={onClick}>
      <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
      {hasFile ? "Remplacer" : label}
    </Button>
  );
}

export default function CandidateDocumentsPage() {
  const [state, setState] = useState(null);
  const [dialog, setDialog] = useState(null); // identity | social | prodoc | jobs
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

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Mes documents"
        description="Suivez la vérification de votre dossier : pièce d'identité, sécurité sociale et documents professionnels."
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

      <section className="flex flex-col gap-3">
        <SectionTitle>Identité</SectionTitle>
        <ListGroup>
          <ListRow
            icon={IdCard}
            title="Pièce d'identité"
            subtitle={
              [
                ID_TYPES[profile.id_type] ?? (profile.id_type ? profile.id_type : "Non envoyée"),
                profile.id_validity_date && `Valable jusqu'au ${formatDate(profile.id_validity_date)}`,
              ]
                .filter(Boolean)
                .join(" · ") || null
            }
            trailing={
              <span className="flex items-center gap-1.5">
                {!idLocked && <SendButton hasFile={idHasFile} onClick={() => setDialog("identity")} label="Envoyer" />}
                <StatusPill map={DOCUMENT_STATUS} status={documentStatus(profile.id_verification_status)} />
              </span>
            }
          />
          {idFiles.map(([label, url]) => (
            <ListRow
              key={label}
              icon={FileText}
              iconTone="bg-muted text-muted-foreground"
              title={label}
              trailing={<ViewButton url={url} label={label} />}
            />
          ))}
          <ListRow
            icon={ShieldCheck}
            title="Sécurité sociale"
            subtitle={SOCIAL_DOC_TYPES[profile.social_security_doc_type] ?? "Non envoyée"}
            trailing={
              <span className="flex items-center gap-1.5">
                {profile.social_security_verification_status !== "verified" && (
                  <SendButton
                    hasFile={!!profile.social_security_document_url}
                    onClick={() => setDialog("social")}
                    label="Envoyer"
                  />
                )}
                <StatusPill
                  map={DOCUMENT_STATUS}
                  status={documentStatus(profile.social_security_verification_status)}
                />
              </span>
            }
          />
          {/* Fichier envoyé, sur sa propre ligne comme ceux de la pièce d'identité */}
          {profile.social_security_document_url && (
            <ListRow
              icon={FileText}
              iconTone="bg-muted text-muted-foreground"
              title={SOCIAL_DOC_TYPES[profile.social_security_doc_type] ?? "Justificatif de sécurité sociale"}
              trailing={
                <ViewButton
                  url={profile.social_security_document_url}
                  label={SOCIAL_DOC_TYPES[profile.social_security_doc_type] ?? "Justificatif de sécurité sociale"}
                />
              }
            />
          )}
        </ListGroup>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle
          action={
            <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setDialog("jobs")}>
              {jobIds.length ? "Modifier mes métiers" : "Choisir mes métiers"}
            </Button>
          }
        >
          Documents exigés par mes métiers
        </SectionTitle>
        {suggestedJobs.length > 0 && (
          <ListGroup>
            {suggestedJobs.map((job) => (
              <ListRow
                key={job.id}
                icon={Briefcase}
                title={`${job.acronym} · ${job.name}`}
                subtitle="Vos documents correspondent à ce métier"
                trailing={
                  <Button size="sm" variant="outline" className="shrink-0 rounded-full" onClick={() => addJob(job)}>
                    <Plus className="mr-1 size-3.5" aria-hidden="true" />
                    Ajouter
                  </Button>
                }
              />
            ))}
          </ListGroup>
        )}
        {checklist.length === 0 ? (
          <ListGroup>
            <ListRow
              icon={Briefcase}
              title="Aucun métier choisi"
              subtitle="Choisissez vos métiers : WeSafe vous indique les documents à fournir pour chacun."
            />
          </ListGroup>
        ) : (
          checklist.map((job) => (
            <div key={job.id} className="flex flex-col gap-2">
              <p className="font-medium text-sm">
                {job.label}
                {job.name && job.name !== job.label && <span className="text-muted-foreground"> · {job.name}</span>}
              </p>
              <ListGroup>
                {job.items.length === 0 ? (
                  <ListRow icon={BadgeCheck} title="Aucun document exigé" />
                ) : (
                  job.items.map((item) => (
                    <ListRow
                      key={item.key}
                      icon={item.state === "ok" || item.state === "declared" ? BadgeCheck : FileText}
                      iconTone={
                        item.state === "ok" || item.state === "declared" ? undefined : "bg-muted text-muted-foreground"
                      }
                      title={item.label}
                      trailing={<StatusPill map={CHECK_STATUS} status={item.state} />}
                    />
                  ))
                )}
              </ListGroup>
            </div>
          ))
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle
          action={
            <Button size="sm" className="rounded-full" onClick={() => setDialog("prodoc")}>
              <Plus className="mr-1 size-3.5" aria-hidden="true" />
              Ajouter un document
            </Button>
          }
        >
          Documents professionnels
        </SectionTitle>
        <ListGroup>
          {docs.length === 0 ? (
            <ListRow
              icon={FileText}
              title="Aucun document professionnel"
              subtitle="Carte CNAPS, diplômes, certificats : ajoutez-les pour postuler aux offres."
            />
          ) : (
            docs.map((d) => (
              <ListRow
                key={`${d._category}:${d.id}`}
                icon={FileText}
                title={d.label}
                subtitle={[
                  d.kind,
                  d.number && `N° ${d.number}`,
                  d.expires_at &&
                    (new Date(d.expires_at) <= new Date()
                      ? `Expiré le ${formatDate(d.expires_at)}`
                      : `Expire le ${formatDate(d.expires_at)}`),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  <span className="flex items-center gap-1">
                    <ViewButton url={d.document_url} label={d.label} />
                    <StatusPill map={DOCUMENT_STATUS} status={documentStatus(d.status)} />
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-full"
                          aria-label={`Actions : ${d.label}`}
                        >
                          <MoreHorizontal className="size-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem variant="destructive" onClick={() => setToDelete(d)}>
                          <Trash2 />
                          Supprimer
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                }
              />
            ))
          )}
        </ListGroup>
      </section>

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
        isBeginner={profile.is_beginner}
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
