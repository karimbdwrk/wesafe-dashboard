"use client";

import { useEffect, useState } from "react";

import { BadgeCheck, Briefcase, Eye, FileText, IdCard, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CERTIFICATIONS, getCertificationLabel } from "@/constants/certifications";
import { CNAPS_CARDS, getCnapsCardLabel } from "@/constants/cnapscards";
import { DIPLOMAS, getDiplomaLabel } from "@/constants/diplomas";
import { currentCandidateId, DOCUMENT_STATUS, documentStatus, fetchMyDocuments } from "@/lib/candidate/candidate";
import { getJobDocumentChecklist } from "@/lib/candidate/job-documents";
import { openStorageFile } from "@/lib/storage/signed-url";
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
import { AppOnlyNote } from "../_components/app-only-note";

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
      message: profile.reject_message || "Un ou plusieurs documents ont été refusés. Renvoyez-les depuis l'app.",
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
      onClick={() => openStorageFile(url)}
      aria-label={`Voir ${label}`}
    >
      <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
      Voir
    </Button>
  );
}

export default function CandidateDocumentsPage() {
  const [state, setState] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        setState(await fetchMyDocuments(await currentCandidateId()));
      } catch (e) {
        console.error("[candidat] documents :", e);
        toast.error("Impossible de charger vos documents.");
        setState({ error: true });
      }
    })();
  }, []);

  if (!state) return <PageSkeleton />;
  if (state.error)
    return <EmptyState icon={FileText} title="Documents indisponibles" description="Réessayez dans un instant." />;

  const { profile, documents } = state;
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
  const checklist = getJobDocumentChecklist(profile.job_categories ?? [], docs, profile.driving_licenses);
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
            trailing={<StatusPill map={DOCUMENT_STATUS} status={documentStatus(profile.id_verification_status)} />}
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
              <span className="flex items-center gap-1">
                <ViewButton url={profile.social_security_document_url} label="le justificatif de sécurité sociale" />
                <StatusPill
                  map={DOCUMENT_STATUS}
                  status={documentStatus(profile.social_security_verification_status)}
                />
              </span>
            }
          />
        </ListGroup>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Documents exigés par mes métiers</SectionTitle>
        {checklist.length === 0 ? (
          <ListGroup>
            <ListRow
              icon={Briefcase}
              title="Aucun métier choisi"
              subtitle="Choisissez vos métiers dans l'app : WeSafe vous indique les documents à fournir."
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
        <SectionTitle>Documents envoyés</SectionTitle>
        <ListGroup>
          {docs.length === 0 ? (
            <ListRow
              icon={FileText}
              title="Aucun document professionnel"
              subtitle="Carte CNAPS, diplômes, certificats : ajoutez-les depuis l'app."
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
                  </span>
                }
              />
            ))
          )}
        </ListGroup>
      </section>

      <AppOnlyNote title="Ajouter ou remplacer un document">
        Les documents se photographient avec l'app WeSafe, pour garantir une image lisible. Ouvrez Compte &gt; Documents
        professionnels.
      </AppOnlyNote>
    </div>
  );
}
