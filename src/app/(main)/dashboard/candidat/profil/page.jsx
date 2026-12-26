"use client";

import { useCallback, useEffect, useId, useState } from "react";

import Link from "next/link";

import {
  BadgeCheck,
  Bell,
  Briefcase,
  Camera,
  Check,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  IdCard,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Signature,
  Smartphone,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CATEGORY } from "@/constants/categories";
import { CERTIFICATIONS, getCertificationLabel } from "@/constants/certifications";
import { CNAPS_CARDS, getCnapsCardLabel } from "@/constants/cnapscards";
import { DIPLOMAS, getDiplomaLabel } from "@/constants/diplomas";
import {
  currentCandidateId,
  DOCUMENT_STATUS,
  documentStatus,
  fetchMyProfile,
  PROFILE_STATUS,
  updateMyPreference,
} from "@/lib/candidate/candidate";
import { hoboInfo, isHoboCertification } from "@/lib/candidate/hobo";
import { candidateChecklist, phoneToInput, uploadMyAvatar } from "@/lib/candidate/profile";
import { useSignedUrl } from "@/lib/storage/signed-url";
import { supabase } from "@/lib/supabase/supabaseClient";
import { formatDate } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import {
  ListGroup,
  ListRow,
  Meter,
  PageSkeleton,
  Pill,
  SectionTitle,
  StatusBanner,
  StatusPill,
  Surface,
} from "../../_components/space-ui";
import { QrCodeButton } from "../_components/qr-code-dialog";
import { JobsDialog } from "../documents/_components/document-dialogs";

const MAX_AVATAR_SIZE = 10 * 1024 * 1024;

/** Libellé d'un document pro : types enregistrés en clé (« surveillance_humaine ») ou en sigle (« SST »). */
const docLabel = (map, fallback, type) => {
  const item = map[String(type ?? "").toLowerCase()];
  return item ? `${item.acronym} · ${item.name}` : fallback(type);
};

/** « 0612345678 » → « 06 12 34 56 78 ». */
const formatPhone = (phone) =>
  phoneToInput(phone)
    .replace(/(\d{2})(?=\d)/g, "$1 ")
    .trim();

/** Couleur de l'icône d'une vérification selon son statut. */
const TILE_TONE = {
  verified: "bg-green-500/10 text-green-600 dark:text-green-400",
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400",
  missing: "bg-muted text-muted-foreground",
};

function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** Photo de profil cliquable : choisir une image l'envoie aussitôt (recadrée en carré). */
function AvatarPicker({ inputId, url, name, candidateId, onChange }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(null);
  const src = url && url !== failed ? url : null;

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choisissez une image (JPG, PNG…).");
    if (file.size > MAX_AVATAR_SIZE) return toast.error("Image trop lourde (10 Mo maximum).");
    setBusy(true);
    try {
      onChange(await uploadMyAvatar(candidateId, file));
      toast.success("Photo de profil mise à jour.");
    } catch (err) {
      console.error("[candidat] photo :", err);
      toast.error(
        err?.message === "unsupported_image"
          ? "Ce format d'image n'est pas lu par votre navigateur. Essayez un JPG ou un PNG."
          : "La photo n'a pas été envoyée. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <label
      htmlFor={inputId}
      className="group relative block size-20 shrink-0 cursor-pointer rounded-full outline-none ring-4 ring-card sm:size-24 [-webkit-tap-highlight-color:transparent] has-[:focus-visible]:ring-ring/60"
    >
      <span className="sr-only">{src ? "Changer la photo de profil" : "Ajouter une photo de profil"}</span>
      <span className="flex size-full items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-2xl text-primary tracking-[-0.02em]">
        {src ? (
          // biome-ignore lint/performance/noImgElement: photo hébergée sur Supabase Storage, domaine non déclaré pour next/image
          <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(src)} />
        ) : (
          <span aria-hidden="true">{initials(name)}</span>
        )}
      </span>
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white transition-opacity duration-150",
          busy ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-active:opacity-100",
        )}
        aria-hidden="true"
      >
        {busy ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-6" />}
      </span>
      {!busy && (
        <span
          className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm"
          aria-hidden="true"
        >
          <Camera className="size-3.5" />
        </span>
      )}
      <input id={inputId} type="file" accept="image/*" className="sr-only" onChange={pick} disabled={busy} />
    </label>
  );
}

function ContactItem({ icon: Icon, children }) {
  return (
    <li className="flex min-w-0 items-center gap-1.5">
      <Icon className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

/** Une étape du dossier : faite (coche verte), refusée (croix rouge) ou à faire (lien). */
function ChecklistItem({ item, avatarInputId }) {
  const status = item.rejected && !item.done ? "rejected" : item.done ? "done" : "todo";
  const mark = (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full",
        status === "done" && "bg-green-500 text-white",
        status === "rejected" && "bg-red-500 text-white",
        status === "todo" && "border-2 border-muted-foreground/30 border-dashed",
      )}
      aria-hidden="true"
    >
      {status === "done" && <Check className="size-3.5" strokeWidth={3} />}
      {status === "rejected" && <X className="size-3.5" strokeWidth={3} />}
    </span>
  );
  const text = (
    <span className="min-w-0 flex-1">
      <span className={cn("block text-sm", status === "done" ? "text-muted-foreground" : "font-medium")}>
        {item.label}
      </span>
      {status === "rejected" && (
        <span className="block text-red-600 text-xs dark:text-red-400">Refusé, à renvoyer</span>
      )}
      {status === "todo" && !item.where && (
        <span className="block text-muted-foreground text-xs">Dans l'app WeSafe</span>
      )}
    </span>
  );
  const cls = "flex items-center gap-3 rounded-xl px-3 py-2.5";
  if (status === "done" || !item.where) {
    return (
      <li className={cls}>
        {mark}
        {text}
        {status !== "done" && <Smartphone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </li>
    );
  }
  const interactive = cn(
    cls,
    "w-full cursor-pointer text-left transition-colors duration-200 hover:bg-muted/60 active:bg-muted active:duration-0",
  );
  const chevron = <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />;
  return (
    <li>
      {item.where === "avatar" ? (
        <label htmlFor={avatarInputId} className={interactive}>
          {mark}
          {text}
          {chevron}
        </label>
      ) : (
        <Link href={item.where} className={interactive}>
          {mark}
          {text}
          {chevron}
        </Link>
      )}
    </li>
  );
}

/** Pièce d'identité / sécurité sociale : tuile colorée selon le statut, vers « Mes documents ». */
function VerificationTile({ icon: Icon, title, status }) {
  return (
    <Link
      href="/dashboard/candidat/documents"
      className="flex items-center gap-3.5 rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition-colors duration-200 hover:bg-muted/40 active:bg-muted active:duration-0"
    >
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", TILE_TONE[status])}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-[0.9375rem] tracking-[-0.005em]">{title}</span>
        <StatusPill map={DOCUMENT_STATUS} status={status} className="mt-1.5" />
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
    </Link>
  );
}

// Une signature se dessine : « À créer » plutôt que « À envoyer »
const SIGNATURE_STATUS = { ...DOCUMENT_STATUS, missing: { ...DOCUMENT_STATUS.missing, label: "À créer" } };

/** Textes de la signature manuscrite, selon son statut (profiles.signature_status, comme dans l'app). */
const SIGNATURE_TEXT = {
  missing:
    "Créez-la dans l'app WeSafe (Mon compte, puis Signature). Elle est apposée sur vos contrats : sans elle, vous ne pouvez pas les signer.",
  pending: "Notre équipe la vérifie. Vous pouvez déjà signer vos contrats avec.",
  verified: "Elle est apposée sur les contrats que vous signez.",
  rejected: "Elle n'a pas été acceptée : refaites-la dans l'app WeSafe (Mon compte, puis Signature).",
};

/**
 * Signature manuscrite : aperçu et statut. Elle se dessine dans l'app
 * (signature.jsx) ; le site l'affiche seulement.
 */
function SignatureCard({ url, status, profileId }) {
  // Bucket privé : lien temporaire (undefined pendant sa création)
  const signedUrl = useSignedUrl(url);
  // Motif du refus saisi par l'équipe : profile_sensitive (lisible par le seul titulaire)
  const [reason, setReason] = useState(null);
  useEffect(() => {
    if (status !== "rejected" || !profileId) return;
    supabase
      .from("profile_sensitive")
      .select("*")
      .eq("id", profileId)
      .maybeSingle()
      .then(({ data }) => setReason(data?.signature_rejection_reason || null));
  }, [status, profileId]);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-xs sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", TILE_TONE[status])}>
          <Signature className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[0.9375rem] tracking-[-0.005em]">Signature manuscrite</span>
            <StatusPill map={SIGNATURE_STATUS} status={status} />
          </span>
          <span className="mt-1 block text-muted-foreground text-sm leading-relaxed">{SIGNATURE_TEXT[status]}</span>
          {status === "rejected" && reason && (
            <span className="mt-1 block text-red-600 text-sm dark:text-red-400">Motif du refus : {reason}</span>
          )}
        </span>
      </div>
      {url ? (
        <span className="flex h-16 w-full shrink-0 items-center justify-center rounded-xl border border-border/60 bg-white px-3 sm:w-44">
          {signedUrl ? (
            // biome-ignore lint/performance/noImgElement: lien signé temporaire, petite taille
            <img src={signedUrl} alt="Votre signature" className="max-h-full max-w-full object-contain" />
          ) : (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement de la signature" />
          )}
        </span>
      ) : (
        <span className="flex h-16 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-border/70 border-dashed text-muted-foreground text-xs sm:w-44">
          <Smartphone className="size-4" aria-hidden="true" />
          Dans l'app WeSafe
        </span>
      )}
    </div>
  );
}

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
  const avatarInputId = useId();
  const [state, setState] = useState(null);
  const [saving, setSaving] = useState(null);
  const [jobsOpen, setJobsOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const id = await currentCandidateId();
      setState({ id, ...(await fetchMyProfile(id)) });
    } catch (e) {
      console.error("[candidat] profil :", e);
      toast.error("Impossible de charger votre profil.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return <PageSkeleton />;

  const { id, profile, documents, recyclingAlerts } = state;
  const name = [profile.firstname, profile.lastname].filter(Boolean).join(" ") || "Mon profil";
  const place = [profile.postcode, profile.city].filter(Boolean).join(" ");

  const jobs = (profile.job_categories ?? []).map((jid) => CATEGORY.find((c) => c.id === jid)).filter(Boolean);
  const checklist = candidateChecklist(profile, documents);
  const doneCount = checklist.filter((i) => i.done).length;
  const percent = Math.round((doneCount / checklist.length) * 100);
  const complete = doneCount === checklist.length;
  // À faire d'abord, puis ce qui est fait
  const orderedChecklist = [...checklist.filter((i) => !i.done), ...checklist.filter((i) => i.done)];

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
    <div className="flex flex-col gap-6">
      {/* Carte d'identité du profil */}
      <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-xs">
        <div
          className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-primary/15 to-transparent sm:h-24"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-4 px-5 pt-8 pb-5 sm:flex-row sm:items-end sm:gap-5 sm:px-6 sm:pt-10 sm:pb-6">
          <AvatarPicker
            inputId={avatarInputId}
            url={profile.avatar_url}
            name={name}
            candidateId={id}
            onChange={(url) => setState((s) => ({ ...s, profile: { ...s.profile, avatar_url: url } }))}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">{name}</h1>
              <StatusPill map={PROFILE_STATUS} status={profile.profile_status ?? "pending"} />
              {profile.is_beginner && <Pill className="bg-primary/10 text-primary">Débutant</Pill>}
            </div>
            <ul className="mt-2 flex flex-col gap-1 text-muted-foreground text-sm sm:flex-row sm:flex-wrap sm:gap-x-5">
              {profile.email && <ContactItem icon={Mail}>{profile.email}</ContactItem>}
              {profile.phone && (
                <ContactItem icon={Phone}>
                  {formatPhone(profile.phone)}
                  {profile.phone_status === "verified" && (
                    <BadgeCheck
                      className="ml-1 inline size-3.5 align-[-2px] text-green-600 dark:text-green-400"
                      aria-label="numéro vérifié"
                    />
                  )}
                </ContactItem>
              )}
              {place && <ContactItem icon={MapPin}>{place}</ContactItem>}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <QrCodeButton profile={profile} />
            <Button asChild className="rounded-full">
              <Link href="/dashboard/candidat/profil/modifier">
                <Pencil className="mr-1.5 size-4" aria-hidden="true" />
                Modifier
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {profile.profile_status === "rejected" && (
        <StatusBanner
          banner={{
            tone: "danger",
            title: "Dossier à corriger",
            message: profile.reject_message || "Un ou plusieurs documents ont été refusés. Renvoyez-les.",
          }}
          action={
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/dashboard/candidat/documents">Mes documents</Link>
            </Button>
          }
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Avancement du dossier */}
          <Surface
            title={complete ? "Dossier complet" : "Complétez votre dossier"}
            description={
              complete
                ? "Tout est fourni. Les recruteurs voient un profil complet."
                : "Un dossier complet est validé plus vite et rassure les recruteurs."
            }
            action={
              <span
                className={cn(
                  "font-semibold text-[1.75rem] tabular-nums leading-none tracking-[-0.02em]",
                  complete ? "text-green-600 dark:text-green-400" : "text-primary",
                )}
              >
                {percent} %
              </span>
            }
          >
            <Meter value={doneCount} max={checklist.length} label="Dossier complété" goal />
            <ul className="-mx-3 mt-4 grid grid-cols-1 gap-x-2 sm:grid-cols-2">
              {orderedChecklist.map((item) => (
                <ChecklistItem key={item.key} item={item} avatarInputId={avatarInputId} />
              ))}
            </ul>
          </Surface>

          <div className="flex flex-col gap-3">
            <SectionTitle>Vérifications</SectionTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <VerificationTile
                icon={IdCard}
                title="Pièce d'identité"
                status={documentStatus(profile.id_verification_status)}
              />
              <VerificationTile
                icon={ShieldCheck}
                title="Sécurité sociale"
                status={documentStatus(profile.social_security_verification_status)}
              />
            </div>
            <SignatureCard
              profileId={state.id}
              url={profile.signature_url}
              status={profile.signature_url ? documentStatus(profile.signature_status ?? "pending") : "missing"}
            />
          </div>

          <div className="flex flex-col gap-3">
            <SectionTitle
              action={
                <button
                  type="button"
                  onClick={() => setJobsOpen(true)}
                  className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  {jobs.length ? "Modifier" : "Choisir"}
                </button>
              }
            >
              Mes métiers
            </SectionTitle>
            {jobs.length === 0 ? (
              <button
                type="button"
                onClick={() => setJobsOpen(true)}
                className="flex items-start gap-3.5 rounded-2xl border border-border/70 border-dashed p-4 text-left outline-none transition-colors duration-200 hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-muted active:duration-0"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Briefcase className="size-[1.125rem]" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-[0.9375rem]">Choisir mes métiers</span>
                  <span className="mt-0.5 block text-muted-foreground text-sm leading-relaxed">
                    Les offres vous sont proposées selon vos métiers, et WeSafe vous indique les documents à fournir.
                  </span>
                </span>
              </button>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
                <ul className="flex flex-wrap gap-2">
                  {jobs.map((j) => (
                    <li
                      key={j.id}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary/8 px-3 py-1.5 text-sm ring-1 ring-primary/15 ring-inset"
                    >
                      <span className="font-semibold text-primary">{j.acronym}</span>
                      <span className="truncate text-muted-foreground">{j.name}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href="/dashboard/candidat/documents"
                  className="inline-flex w-fit items-center gap-1 font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  Voir les documents exigés pour mes métiers
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <SectionTitle
              action={
                <Link
                  href="/dashboard/candidat/documents"
                  className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  {proDocs.length ? "Gérer" : "Ajouter"}
                </Link>
              }
            >
              Documents professionnels
            </SectionTitle>
            <ListGroup>
              {proDocs.length === 0 ? (
                <ListRow
                  href="/dashboard/candidat/documents"
                  icon={FileText}
                  iconTone="bg-muted text-muted-foreground"
                  title="Aucun document professionnel"
                  subtitle={
                    profile.is_beginner
                      ? "Facultatif pour un débutant : ajoutez vos diplômes dès que vous les avez."
                      : "Carte CNAPS, diplômes et certificats"
                  }
                />
              ) : (
                proDocs.map((d) => {
                  const status = documentStatus(d.status);
                  // H0B0 : formation, recyclage seulement conseillé
                  const hobo = d.kind === "Certificat" && isHoboCertification(d.type) ? hoboInfo(d) : null;
                  return (
                    <ListRow
                      key={`${d.kind}-${d.id}`}
                      icon={BadgeCheck}
                      iconTone={TILE_TONE[status]}
                      title={hobo ? hobo.title : d.label}
                      subtitle={(hobo
                        ? [hobo.training, hobo.recycle]
                        : [d.kind, d.expires_at && `Expire le ${formatDate(d.expires_at)}`]
                      )
                        .filter(Boolean)
                        .join(" · ")}
                    >
                      <StatusPill map={DOCUMENT_STATUS} status={status} className="mt-1.5" />
                    </ListRow>
                  );
                })
              )}
            </ListGroup>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <SectionTitle>Accès rapide</SectionTitle>
            <ListGroup>
              <ListRow
                href="/dashboard/candidat/profil/modifier"
                icon={Pencil}
                title="Informations personnelles"
                subtitle="Identité, adresse, permis, langues"
              />
              <ListRow href="/dashboard/candidat/cv" icon={Briefcase} title="Mon CV" subtitle="Vos expériences" />
              <ListRow
                href="/dashboard/candidat/documents"
                icon={FolderOpen}
                title="Mes documents"
                subtitle="Pièces, cartes et diplômes"
              />
            </ListGroup>
          </div>

          <div className="flex flex-col gap-3">
            <SectionTitle>Confidentialité et alertes</SectionTitle>
            <ListGroup>
              <PreferenceRow
                icon={Eye}
                title="Profil public"
                subtitle={
                  profile.is_public
                    ? "Visible via son lien. Téléphone, email et numéros de documents restent masqués."
                    : "Seuls les recruteurs et centres avec qui vous êtes en relation le voient."
                }
                checked={!!profile.is_public}
                onChange={(v) => toggle("is_public", v)}
                disabled={saving === "is_public"}
              />
              {profile.is_public && (
                <ListRow href={`/profile/${id}`} icon={ExternalLink} title="Voir mon profil public" />
              )}
              {recyclingAlerts !== null && (
                <PreferenceRow
                  icon={Bell}
                  title="Alertes de recyclage"
                  subtitle="Carte CNAPS, SSIAP ou SST qui expire dans 2 mois : WeSafe vous signale les sessions près de chez vous."
                  checked={recyclingAlerts}
                  onChange={(v) => toggle("recycling_alerts", v)}
                  disabled={saving === "recycling_alerts"}
                />
              )}
            </ListGroup>
          </div>
        </div>
      </div>

      <JobsDialog
        open={jobsOpen}
        onOpenChange={setJobsOpen}
        candidateId={id}
        jobIds={profile.job_categories}
        onDone={load}
      />
    </div>
  );
}
