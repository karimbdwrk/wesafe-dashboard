"use client";

import { useEffect, useId, useState } from "react";

import Link from "next/link";

import {
  BadgeCheck,
  Bell,
  Briefcase,
  ExternalLink,
  Eye,
  FileText,
  IdCard,
  Pencil,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CERTIFICATIONS, getCertificationLabel } from "@/constants/certifications";
import { CNAPS_CARDS, getCnapsCardLabel } from "@/constants/cnapscards";
import { DIPLOMAS, getDiplomaLabel } from "@/constants/diplomas";
import {
  currentCandidateId,
  DOCUMENT_STATUS,
  documentStatus,
  fetchMyProfile,
  updateMyPreference,
} from "@/lib/candidate/candidate";
import { formatDate } from "@/lib/training/training";

import {
  InitialsAvatar,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusPill,
} from "../../_components/space-ui";
import { AppOnlyNote } from "../_components/app-only-note";
import { QrCodeButton } from "../_components/qr-code-dialog";

/** Libellé d'un document pro : types enregistrés en clé (« surveillance_humaine ») ou en sigle (« SST »). */
const docLabel = (map, fallback, type) => {
  const item = map[String(type ?? "").toLowerCase()];
  return item ? `${item.acronym} · ${item.name}` : fallback(type);
};

function PreferenceRow({ icon: Icon, title, subtitle, checked, onChange, disabled }) {
  const id = useId();
  return (
    <li className="flex w-full items-center gap-3.5 px-4 py-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
        <Icon className="size-[1.125rem]" aria-hidden="true" />
      </span>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block font-medium text-[0.9375rem] tracking-[-0.005em]">{title}</span>
        <span className="mt-0.5 block text-muted-foreground text-sm leading-relaxed">{subtitle}</span>
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </li>
  );
}

export default function CandidateProfilePage() {
  const [state, setState] = useState(null);
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const id = await currentCandidateId();
        setState({ id, ...(await fetchMyProfile(id)) });
      } catch (e) {
        console.error("[candidat] profil :", e);
        toast.error("Impossible de charger votre profil.");
      }
    })();
  }, []);

  if (!state) return <PageSkeleton />;

  const { id, profile, documents, recyclingAlerts } = state;
  const name = [profile.firstname, profile.lastname].filter(Boolean).join(" ") || "Mon profil";

  async function toggle(field, value) {
    const key = field === "is_public" ? "profile" : "recyclingAlerts";
    const previous = state;
    setSaving(field);
    setState((s) =>
      key === "profile" ? { ...s, profile: { ...s.profile, [field]: value } } : { ...s, recyclingAlerts: value },
    );
    try {
      await updateMyPreference(id, field, value);
      toast.success(
        field === "is_public"
          ? value
            ? "Votre profil est maintenant public."
            : "Votre profil n'est plus public."
          : value
            ? "Vous serez prévenu avant l'expiration de vos cartes."
            : "Alertes de recyclage désactivées.",
      );
    } catch (e) {
      console.error("[candidat] préférence :", e);
      setState(previous);
      toast.error("La modification n'a pas été enregistrée. Réessayez.");
    } finally {
      setSaving(null);
    }
  }

  const proDocs = [
    ...documents.cnaps.map((d) => ({
      ...d,
      label: docLabel(CNAPS_CARDS, getCnapsCardLabel, d.type),
      kind: "Carte CNAPS",
    })),
    ...documents.diplomas.map((d) => ({ ...d, label: docLabel(DIPLOMAS, getDiplomaLabel, d.type), kind: "Diplôme" })),
    ...documents.certifications.map((d) => ({
      ...d,
      label: docLabel(CERTIFICATIONS, getCertificationLabel, d.type),
      kind: "Certificat",
    })),
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        leading={<InitialsAvatar name={name} />}
        title={name}
        description={[profile.email, profile.phone, [profile.postcode, profile.city].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(" · ")}
        meta={profile.is_beginner ? <span className="text-muted-foreground text-sm">Débutant</span> : null}
        actions={
          <>
            <QrCodeButton profile={profile} />
            <Button asChild className="rounded-full">
              <Link href="/dashboard/candidat/profil/modifier">
                <Pencil className="mr-1.5 size-4" aria-hidden="true" />
                Modifier mon profil
              </Link>
            </Button>
          </>
        }
      />

      <ListGroup>
        <ListRow
          href="/dashboard/candidat/profil/modifier"
          icon={Pencil}
          title="Informations personnelles"
          subtitle="Identité, mobile, adresse, permis, langues"
        />
        <ListRow
          href="/dashboard/candidat/cv"
          icon={Briefcase}
          title="Mon CV"
          subtitle="Vos expériences, vues par les recruteurs"
        />
      </ListGroup>

      <div className="flex flex-col gap-3">
        <SectionTitle>Vérifications</SectionTitle>
        <ListGroup>
          <ListRow
            icon={IdCard}
            title="Pièce d'identité"
            trailing={<StatusPill map={DOCUMENT_STATUS} status={documentStatus(profile.id_verification_status)} />}
          />
          <ListRow
            icon={ShieldCheck}
            title="Sécurité sociale"
            trailing={
              <StatusPill map={DOCUMENT_STATUS} status={documentStatus(profile.social_security_verification_status)} />
            }
          />
          <ListRow
            icon={Phone}
            title="Téléphone"
            trailing={<StatusPill map={DOCUMENT_STATUS} status={documentStatus(profile.phone_status)} />}
          />
        </ListGroup>
      </div>

      <div className="flex flex-col gap-3">
        <SectionTitle>Documents professionnels</SectionTitle>
        <ListGroup>
          {proDocs.length === 0 ? (
            <ListRow
              icon={FileText}
              title="Aucun document professionnel"
              subtitle="Ajoutez votre carte CNAPS, vos diplômes et certificats depuis « Mes documents »."
            />
          ) : (
            proDocs.map((d) => (
              <ListRow
                key={`${d.kind}-${d.id}`}
                icon={BadgeCheck}
                title={d.label}
                subtitle={[d.kind, d.expires_at && `Expire le ${formatDate(d.expires_at)}`].filter(Boolean).join(" · ")}
                trailing={<StatusPill map={DOCUMENT_STATUS} status={documentStatus(d.status)} />}
              />
            ))
          )}
        </ListGroup>
      </div>

      <div className="flex flex-col gap-3">
        <SectionTitle>Confidentialité et alertes</SectionTitle>
        <ListGroup>
          <PreferenceRow
            icon={Eye}
            title="Profil public sur le site"
            subtitle={
              profile.is_public
                ? "Tout le monde peut voir votre profil via son lien. Téléphone, email et numéros de documents restent masqués."
                : "Seuls les recruteurs et centres avec qui vous êtes en relation voient votre profil."
            }
            checked={!!profile.is_public}
            onChange={(v) => toggle("is_public", v)}
            disabled={saving === "is_public"}
          />
          {profile.is_public && (
            <ListRow
              href={`/profile/${id}`}
              icon={ExternalLink}
              title="Voir mon profil public"
              subtitle={`wesafeapp.fr/profile/${id}`}
            />
          )}
          {recyclingAlerts !== null && (
            <PreferenceRow
              icon={Bell}
              title="Alertes de recyclage"
              subtitle="Quand votre carte CNAPS, votre SSIAP ou votre SST expire dans les 2 mois, WeSafe vous signale les sessions de recyclage près de chez vous. Les centres ne voient jamais qui est concerné."
              checked={recyclingAlerts}
              onChange={(v) => toggle("recycling_alerts", v)}
              disabled={saving === "recycling_alerts"}
            />
          )}
        </ListGroup>
      </div>

      <AppOnlyNote title="Dans l'app WeSafe">
        Votre signature manuscrite s'enregistre dans l'app. Vos documents s'envoient depuis « Mes documents ».
      </AppOnlyNote>
    </div>
  );
}
