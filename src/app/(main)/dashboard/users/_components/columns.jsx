import React, { useEffect, useRef, useState } from "react";

import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import axios from "axios";
import { ChevronRight, FileText, HeartPulse, IdCard, Pencil, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HOBO_EMPLOYER_NOTE, hoboInfo, isHoboCertification } from "@/lib/candidate/hobo";
import { docDisplayLabel } from "@/lib/candidate/job-documents";
import {
  isSsiapDiploma,
  needsRenewalProof,
  renewalTypeLabel,
  SSIAP_HOURS_OPTIONS,
  ssiapAdvice,
} from "@/lib/candidate/ssiap";
import { isSstCertification, sstAdvice, sstNeedsMac } from "@/lib/candidate/sst";
import { supabase } from "@/lib/supabase/supabaseClient";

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
  ReviewField,
  ReviewNote,
  reviewInputClass,
} from "./review-dialog";

async function sendProfileStatusNotification({ profile, newStatus, rejectReason }) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !profile.id) return;

  const statusMessages = {
    verified: {
      title: "🎉 Félicitations, votre profil est vérifié !",
      body: "Votre profil a été vérifié avec succès. Vous pouvez désormais postuler aux offres d'emploi disponibles sur WeSafe et être contacté par des entreprises.",
    },
    rejected: {
      title: "Votre profil a été refusé",
      body: "Votre profil n'a pas pu être validé en l'état. Veuillez mettre à jour vos documents refusés depuis votre espace personnel, puis soumettre à nouveau votre dossier.",
    },
    suspended: {
      title: "Votre profil a été suspendu",
      body: "Votre profil est temporairement suspendu. Pour obtenir plus d'informations et régulariser votre situation, veuillez contacter le support WeSafe.",
    },
    pending: {
      title: "Votre profil est en cours de vérification",
      body: "Votre dossier est en cours d'examen par notre équipe. Vous serez notifié dès que la vérification sera terminée.",
    },
  };

  const message = statusMessages[newStatus] ?? {
    title: "Votre profil a été mis à jour",
    body: `Le statut de votre profil est désormais : ${newStatus}.`,
  };

  // Notification in-app
  await supabase.from("notifications").insert({
    actor_id: user.id,
    recipient_id: profile.id,
    type: "profile_status_update",
    title: message.title,
    body: message.body,
    entity_type: "profile_review",
    entity_id: profile.id,
    is_read: false,
    metadata: { screen: "notifications" },
  });

  // E-mail via Edge Function (uniquement pour les statuts actionnables)
  if (newStatus !== "pending" && profile.email) {
    try {
      await supabase.functions.invoke("send-profile-status-email", {
        body: {
          email: profile.email,
          firstName: profile.firstname || "Candidat",
          status: newStatus,
          statusDate: new Date().toISOString(),
          reason: rejectReason || undefined,
        },
      });
    } catch (err) {
      console.error("[sendProfileStatusNotification] Erreur envoi email:", err);
    }
  }
}

/** Catégorie des documents pro selon leur table (référentiels de job-documents). */
const PRO_DOC_CATEGORY = { user_cnaps_cards: "cnaps", user_diplomas: "diploma", user_certifications: "certification" };

/** Nom lisible d'un document pro (« carte CNAPS APS », « diplôme TFP APS »…) et son genre. */
function proDocName(doc, tableName) {
  if (tableName === "user_certifications" && isHoboCertification(doc.type))
    return { name: "formation H0B0", feminine: true };
  const label = docDisplayLabel({ _category: PRO_DOC_CATEGORY[tableName], type: doc.type });
  if (tableName === "user_cnaps_cards") return { name: label.replace(/^Carte/, "carte"), feminine: true };
  if (tableName === "user_diplomas") return { name: `diplôme ${label}`, feminine: false };
  return { name: `certification ${label}`, feminine: true };
}

/**
 * Notification (in-app, push par trigger) et e-mail au candidat après une
 * décision sur l'un de ses documents : « Votre carte CNAPS APS a été refusée »
 * + motif. `name` = nom du document en milieu de phrase, `feminine` = accord.
 */
async function notifyDocumentDecision({ recipientId, name, feminine, status, reason, entityType, entityId, contact }) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !recipientId) return;
  const e = feminine ? "e" : "";
  const verb = { verified: `validé${e}`, rejected: `refusé${e}`, pending: `remis${e} en vérification` }[status];
  const body =
    status === "rejected"
      ? `${reason ? `Motif : ${reason} ` : ""}Envoyez un nouveau document depuis vos documents.`
      : status === "verified"
        ? `Notre équipe a vérifié votre ${name}.`
        : `Notre équipe va de nouveau examiner votre ${name}.`;

  const { error } = await supabase.from("notifications").insert({
    actor_id: user.id,
    recipient_id: recipientId,
    type: "document_status_update",
    title: `Votre ${name} a été ${verb ?? "mis à jour"}`,
    body,
    entity_type: entityType,
    entity_id: entityId,
    is_read: false,
    metadata: { screen: "notifications", go: "documents" },
  });
  if (error) {
    console.error("[notifyDocumentDecision]", error);
    toast.error("Le candidat n'a pas pu être notifié.");
  }

  try {
    // Adresse et prénom : ceux de la ligne affichée, sinon relus dans profiles
    let profile = contact?.email ? contact : null;
    if (!profile) {
      const { data } = await supabase.from("profiles").select("email, firstname").eq("id", recipientId).maybeSingle();
      profile = data;
    }
    if (profile?.email) {
      await supabase.functions.invoke("send-document-status-email", {
        body: {
          email: profile.email,
          recipientName: profile.firstname || profile.email,
          documentLabel: name,
          feminine,
          status,
          reason: status === "rejected" ? reason : undefined,
        },
      });
    }
  } catch (err) {
    console.error("[notifyDocumentDecision] Erreur envoi email:", err);
  }
}

/** Décision sur un document pro (carte CNAPS, diplôme, certification). */
function sendDocumentStatusNotification({ doc, tableName, newStatus, reason }) {
  const entityTypeMap = {
    user_diplomas: "diploma_review",
    user_certifications: "certification_review",
    user_cnaps_cards: "cnaps_card_review",
  };
  const { name, feminine } = proDocName(doc, tableName);
  return notifyDocumentDecision({
    recipientId: doc.user_id,
    name,
    feminine,
    status: newStatus,
    reason,
    entityType: entityTypeMap[tableName] ?? "document_review",
    entityId: doc.id,
  });
}

async function getSignedUrl(url) {
  if (!url) return "";

  // Gère tous les types Supabase : public, authenticated, sign, etc.
  // On extrait bucket + path depuis l'URL (le [^?#]+ ignore le token existant)
  const match = url.match(/storage\/v1\/object\/[^/]+\/([^/]+)\/([^?#]+)/);
  if (!match) {
    console.warn("[getSignedUrl] URL non reconnue :", url);
    return url;
  }

  const bucket = match[1];
  const path = decodeURIComponent(match[2]);

  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 7); // 7 jours

  if (error) {
    console.error("[getSignedUrl] Erreur :", error.message, {
      bucket,
      path,
    });
    return url;
  }

  return data?.signedUrl || url;
}

function AvatarWithFallback({ url, firstname, lastname }) {
  const [error, setError] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const initials = `${firstname?.[0] || ""}${lastname?.[0] || ""}`.toUpperCase() || "?";
  if (!url || error) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black">
        <span className="font-semibold text-white text-xs leading-none">{initials}</span>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="focus:outline-none" onClick={() => setOpen(true)}>
        <img
          src={url}
          alt="avatar"
          className="h-8 w-8 shrink-0 cursor-pointer rounded-full object-cover transition-opacity hover:opacity-80"
          onError={() => setError(true)}
        />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-w-sm items-center justify-center p-4">
          <DialogTitle>
            <VisuallyHidden>
              {firstname} {lastname} – avatar
            </VisuallyHidden>
          </DialogTitle>
          <img src={url} alt="avatar" className="max-h-[70vh] max-w-full rounded-full object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}

const CHIP_TONES = {
  pending: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  verified: "bg-green-500/12 text-green-700 dark:text-green-400",
  rejected: "bg-red-500/12 text-red-700 dark:text-red-400",
  suspended: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
  none: "bg-muted text-muted-foreground",
};

/** Pastille de statut cliquable (déclencheur d'une modale de décision). */
export function StatusChip({ status, label }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full py-0.5 pr-1.5 pl-2.5 font-medium text-xs transition-opacity group-hover:opacity-80 group-active:opacity-60 ${CHIP_TONES[status] ?? CHIP_TONES.none}`}
    >
      {label}
      <ChevronRight className="size-3 opacity-60" aria-hidden="true" />
    </span>
  );
}

const DOC_LABELS = { pending: "À vérifier", verified: "Vérifié", rejected: "Refusé" };
const PROFILE_LABELS = {
  pending: "À valider",
  verified: "Vérifié",
  rejected: "Refusé",
  suspended: "Suspendu",
  deleted: "Supprimé",
};

function getStatusBadge(status) {
  return <StatusChip status={status in DOC_LABELS ? status : "none"} label={DOC_LABELS[status] ?? "Non vérifié"} />;
}

function getProfileStatusBadge(status) {
  return (
    <StatusChip status={status in PROFILE_LABELS ? status : "none"} label={PROFILE_LABELS[status] ?? "Non défini"} />
  );
}

const personName = (p) =>
  [p?.firstname ?? p?.first_name, p?.lastname ?? p?.last_name].filter(Boolean).join(" ") || p?.email || "Candidat";
const joinParts = (...parts) => parts.filter(Boolean).join(" · ");

const SS_DOC_LABELS = {
  carte_vitale: "Carte Vitale",
  social_security_certificate: "Attestation de Sécurité Sociale",
  other: "Autre document",
};

/** Colonne absente (migration pas encore appliquée) : 42703 Postgres ou PGRST204 PostgREST. */
const isMissingColumn = (error) => error?.code === "42703" || error?.code === "PGRST204";

/**
 * Écrit dans profile_sensitive (titulaire + admins). Les motifs de refus
 * (migration 20270201090000 de l'app) sont retirés si leurs colonnes manquent.
 */
async function upsertSensitive(row) {
  const { error } = await supabase.from("profile_sensitive").upsert(row);
  if (!isMissingColumn(error)) return { error };
  const rest = Object.fromEntries(Object.entries(row).filter(([k]) => !k.endsWith("_rejection_reason")));
  if (Object.keys(rest).length <= 1) return { error: null };
  return supabase.from("profile_sensitive").upsert(rest);
}

/** Justificatif de sécurité sociale en milieu de phrase (féminins ; « Autre document » → texte générique). */
const SS_DOC_NAMES = {
  carte_vitale: "carte Vitale",
  social_security_certificate: "attestation de sécurité sociale",
};

export function SocialSecurityModal({ row, onChange }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(row.original.social_security_verification_status ?? "pending");
  // Numéro stocké dans profile_sensitive (titulaire + admins), chargé à l'ouverture
  const [socialSecurityNumber, setSocialSecurityNumber] = useState("");
  const [signedUrl, setSignedUrl] = useState("");
  const [loadingUrl, setLoadingUrl] = useState(false);

  const [reason, setReason] = useState("");
  const docUrl = row.original.social_security_document_url;
  const ssDocLabel = SS_DOC_LABELS[row.original.social_security_doc_type] || "document Sécurité Sociale";

  const handleChange = async () => {
    const { error } = await supabase
      .from("profiles")
      .update({ social_security_verification_status: status })
      .eq("id", row.original.id);
    const { error: ssnError } = error
      ? { error: null }
      : await upsertSensitive({
          id: row.original.id,
          social_security_number: socialSecurityNumber.trim() || null,
          // Motif gardé pour le candidat (effacé en base si le statut n'est plus « refusé »)
          social_security_rejection_reason: status === "rejected" ? reason.trim() || null : null,
        });
    if (error || ssnError) {
      toast.error("Erreur lors de la mise à jour");
      return;
    }
    const changed = row.original.social_security_verification_status !== status;
    row.original.social_security_verification_status = status;
    toast.success("Statut mis à jour !");
    setOpen(false);
    onChange?.();
    // Numéro corrigé sans changer de statut : pas de notification
    if (!changed) return;
    await notifyDocumentDecision({
      recipientId: row.original.id,
      // « carte Vitale », « attestation de sécurité sociale »…
      name: SS_DOC_NAMES[row.original.social_security_doc_type] ?? "justificatif de sécurité sociale",
      feminine: row.original.social_security_doc_type in SS_DOC_NAMES,
      status,
      reason: reason.trim() || undefined,
      entityType: "social_security_review",
      entityId: row.original.id,
      contact: row.original,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={async (isOpen) => {
        setOpen(isOpen);
        if (isOpen) {
          setStatus(row.original.social_security_verification_status ?? "pending");
          setReason("");
          setSocialSecurityNumber("");
          // Toutes les colonnes : le motif du refus n'existe qu'après la migration 20270201090000
          supabase
            .from("profile_sensitive")
            .select("*")
            .eq("id", row.original.id)
            .maybeSingle()
            .then(({ data }) => {
              setSocialSecurityNumber(data?.social_security_number || "");
              if (row.original.social_security_verification_status === "rejected")
                setReason(data?.social_security_rejection_reason || "");
            });
          if (docUrl) {
            setLoadingUrl(true);
            setSignedUrl(await getSignedUrl(docUrl));
            setLoadingUrl(false);
          }
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="group rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {getStatusBadge(row.original.social_security_verification_status)}
        </button>
      </DialogTrigger>
      <ReviewContent
        icon={HeartPulse}
        title="Sécurité sociale"
        subtitle={joinParts(personName(row.original), SS_DOC_LABELS[row.original.social_security_doc_type])}
        onSave={handleChange}
        canSave={status !== "rejected" || !!reason.trim()}
      >
        <DocumentPreview url={signedUrl} kind={fileKind(docUrl)} loading={loadingUrl} caption={ssDocLabel} />
        <ReviewField label="Numéro de sécurité sociale" htmlFor={`ss-${row.original.id}`}>
          <input
            id={`ss-${row.original.id}`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className={`${reviewInputClass} font-mono tracking-wide`}
            value={socialSecurityNumber}
            onChange={(e) => setSocialSecurityNumber(e.target.value)}
          />
        </ReviewField>
        <DecisionPicker
          value={status}
          onChange={setStatus}
          options={documentDecisions()}
          current={row.original.social_security_verification_status}
        />
        {status === "rejected" && (
          <ReasonField
            label="Motif du refus"
            value={reason}
            onChange={setReason}
            placeholder="Expliquer au candidat ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
            required
          />
        )}
      </ReviewContent>
    </Dialog>
  );
}

const PROFILE_DECISIONS = [
  { key: "pending", label: "En attente", description: "Le profil reste en cours de vérification." },
  { key: "verified", label: "Validé", description: "Le profil est validé : le candidat peut postuler." },
  { key: "rejected", label: "Refusé", description: "Le profil est refusé. Le motif est envoyé au candidat." },
  { key: "suspended", label: "Suspendu", description: "Le profil est temporairement suspendu." },
];

/**
 * Décision sur le statut d'un profil. Sans `open`, la pastille de statut sert
 * de déclencheur (colonne du tableau) ; avec `open` / `onOpenChange`, la modale
 * est pilotée par la fiche (encart « Statut du compte ») et affiche `recap`.
 */
export function StatusModal({ row, updateRowStatus, open: openProp, onOpenChange, recap }) {
  const [openState, setOpenState] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (value) => (controlled ? onOpenChange?.(value) : setOpenState(value));
  const [selected, setSelected] = useState(row.original.profile_status ?? "pending");
  const [rejectReason, setRejectReason] = useState(row.original.reject_message ?? "");

  const current = PROFILE_DECISIONS.find((d) => d.key === selected) ?? PROFILE_DECISIONS[0];

  // À chaque ouverture, repartir du statut enregistré
  useEffect(() => {
    if (!open) return;
    setSelected(row.original.profile_status ?? "pending");
    setRejectReason(row.original.reject_message ?? "");
  }, [open, row.original.profile_status, row.original.reject_message]);

  const handleChange = async () => {
    if (selected === "rejected" && !rejectReason.trim()) return;
    const updatePayload = { profile_status: selected };
    updatePayload.reject_message = selected === "rejected" ? rejectReason.trim() : null;
    const { error } = await supabase.from("profiles").update(updatePayload).eq("id", row.original.id);
    if (error) {
      toast.error("Erreur lors de la mise à jour");
      return;
    }
    toast.success("Statut mis à jour !");
    setOpen(false);
    updateRowStatus(selected);
    await sendProfileStatusNotification({
      profile: row.original,
      newStatus: selected,
      rejectReason: selected === "rejected" ? rejectReason.trim() : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger asChild>
          <button
            type="button"
            className="group rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {getProfileStatusBadge(row.original.profile_status)}
          </button>
        </DialogTrigger>
      )}
      <ReviewContent
        icon={UserCheck}
        title="Statut du profil"
        subtitle={personName(row.original)}
        onSave={handleChange}
        canSave={!(selected === "rejected" && !rejectReason.trim())}
      >
        {row.original.is_beginner && (
          <ReviewNote tone="success">
            Débute dans la sécurité : vérifiez l&apos;identité uniquement, aucun document pro n&apos;est attendu. Il ne
            peut pas postuler aux offres tant qu&apos;il n&apos;a pas de carte pro.
          </ReviewNote>
        )}
        {recap}
        <div className="flex flex-col gap-2">
          <DecisionPicker
            value={selected}
            onChange={setSelected}
            options={PROFILE_DECISIONS}
            current={row.original.profile_status}
          />
          <p className="px-1 text-muted-foreground text-xs">{current.description}</p>
        </div>
        {selected === "rejected" && (
          <ReasonField
            label="Motif du refus"
            value={rejectReason}
            onChange={setRejectReason}
            placeholder="Expliquer la raison du refus…"
            required
          />
        )}
      </ReviewContent>
    </Dialog>
  );
}

function flagEmoji(code) {
  if (!code) return "";
  const codePoints = code
    .toUpperCase()
    .split("")
    .map((c) => 127397 + c.charCodeAt());
  return String.fromCodePoint(...codePoints);
}

/** Pièce d'identité en milieu de phrase, avec son genre (notification et e-mail). */
const ID_TYPE_NAMES = {
  national_id: { name: "carte nationale d'identité", feminine: true },
  passport: { name: "passeport", feminine: false },
  residence_permit: { name: "titre de séjour", feminine: false },
};

const ID_TYPE_LABELS = {
  national_id: "Carte nationale d'identité",
  passport: "Passeport",
  residence_permit: "Titre de séjour",
};

/** Date locale au format AAAA-MM-JJ (sans décalage de fuseau). */
const toIsoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function IdVerificationModal({ row, onChange }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(row.original.id_verification_status);
  const [validityDate, setValidityDate] = useState(row.original.id_validity_date);
  const [reason, setReason] = useState("");
  const [nationalityQuery, setNationalityQuery] = useState("");
  const [nationalitySuggestions, setNationalitySuggestions] = useState([]);
  const [selectedNationality, setSelectedNationality] = useState(null);
  // Valeur enregistrée par défaut : sinon toute validation effaçait la nationalité
  const [selectedNationalityCode, setSelectedNationalityCode] = useState(row.original.nationality ?? null);
  const [loadingNationalities, setLoadingNationalities] = useState(false);
  const countriesCacheRef = useRef(null);
  const searchTimeoutRef = useRef(null);
  const [signedUrls, setSignedUrls] = useState([]);
  const [loadingUrls, setLoadingUrls] = useState(false);

  // Afficher la nationalité à l'ouverture si le code existe
  useEffect(() => {
    async function fetchNationality() {
      const code = row.original.nationality;
      if (!code) return;
      if (!countriesCacheRef.current) {
        const res = await axios.get("https://restcountries.com/v3.1/all?fields=cca2,translations,flags");
        countriesCacheRef.current = res.data;
      }
      const found = countriesCacheRef.current.find((c) => c.cca2 === code);
      if (found) {
        setSelectedNationality({
          code: found.cca2,
          name: found.translations?.fra?.common || found.cca2,
          flag: flagEmoji(found.cca2),
        });
        setNationalityQuery(found.translations?.fra?.common || found.cca2);
      }
    }
    fetchNationality().catch(() => {
      // Service externe indisponible : on garde simplement le code pays
    });
  }, [row.original.nationality]);

  const idType = row.original.id_type;
  const pages = (() => {
    if (idType === "national_id") {
      return [
        { url: row.original.national_id_front_url, caption: "Recto" },
        { url: row.original.national_id_back_url, caption: "Verso" },
      ];
    }
    if (idType === "passport") return [{ url: row.original.passport_url, caption: "Page d'identité" }];
    if (idType === "residence_permit") {
      return [
        { url: row.original.residence_permit_front_url, caption: "Recto" },
        { url: row.original.residence_permit_back_url, caption: "Verso" },
      ];
    }
    return [];
  })();

  const searchNationality = async (query) => {
    if (query.length < 3) {
      setNationalitySuggestions([]);
      return;
    }
    setLoadingNationalities(true);
    try {
      if (!countriesCacheRef.current) {
        const res = await axios.get("https://restcountries.com/v3.1/all?fields=cca2,translations,flags");
        countriesCacheRef.current = res.data;
      }
      const lower = query.toLowerCase();
      const results = countriesCacheRef.current
        .filter((c) => (c.translations?.fra?.common || "").toLowerCase().includes(lower))
        .slice(0, 8)
        .map((c) => ({
          code: c.cca2,
          name: c.translations?.fra?.common || c.cca2,
          flag: flagEmoji(c.cca2),
        }));
      setNationalitySuggestions(results);
    } catch (e) {
      console.error("searchNationality error:", e);
    } finally {
      setLoadingNationalities(false);
    }
  };

  const handleNationalityChange = (text) => {
    setNationalityQuery(text);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => searchNationality(text), 300);
  };

  const handleSelectNationality = (country) => {
    setSelectedNationality(country);
    setSelectedNationalityCode(country.code);
    setNationalityQuery(country.name);
    setNationalitySuggestions([]);
  };

  const handleChange = async () => {
    const { error } = await supabase
      .from("profiles")
      .update({
        id_verification_status: status,
        id_validity_date: validityDate || null,
        nationality: selectedNationalityCode,
      })
      .eq("id", row.original.id);
    if (error) {
      toast.error("Erreur lors de la mise à jour");
      return;
    }
    toast.success("Données mises à jour !");
    setOpen(false);
    const changed = row.original.id_verification_status !== status;
    // Motif gardé pour le candidat (effacé en base si le statut n'est plus « refusé »)
    if (status === "rejected" || changed) {
      const { error: reasonError } = await upsertSensitive({
        id: row.original.id,
        id_rejection_reason: status === "rejected" ? reason.trim() || null : null,
      });
      if (reasonError) console.error("[IdVerificationModal] motif du refus :", reasonError);
    }
    row.original.id_verification_status = status;
    row.original.id_validity_date = validityDate || null;
    row.original.nationality = selectedNationalityCode;
    onChange?.();
    // Date ou nationalité corrigée sans changer de statut : pas de notification
    if (!changed) return;
    const idName = ID_TYPE_NAMES[idType] ?? { name: "pièce d'identité", feminine: true };
    await notifyDocumentDecision({
      recipientId: row.original.id,
      ...idName,
      status,
      reason: reason.trim() || undefined,
      entityType: "identity_review",
      entityId: row.original.id,
      contact: row.original,
    });
  };

  const expired = validityDate && validityDate < toIsoDay(new Date());

  return (
    <Dialog
      open={open}
      onOpenChange={async (isOpen) => {
        setOpen(isOpen);
        if (isOpen) {
          setStatus(row.original.id_verification_status);
          setValidityDate(row.original.id_validity_date);
          setReason("");
          if (row.original.id_verification_status === "rejected")
            supabase
              .from("profile_sensitive")
              .select("*")
              .eq("id", row.original.id)
              .maybeSingle()
              .then(({ data }) => setReason(data?.id_rejection_reason || ""));
          const urls = pages.map((p) => p.url).filter(Boolean);
          if (urls.length > 0) {
            setLoadingUrls(true);
            setSignedUrls(await Promise.all(pages.map((p) => (p.url ? getSignedUrl(p.url) : ""))));
            setLoadingUrls(false);
          }
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="group rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {getStatusBadge(row.original.id_verification_status)}
        </button>
      </DialogTrigger>
      <ReviewContent
        icon={IdCard}
        title="Pièce d'identité"
        subtitle={joinParts(personName(row.original), ID_TYPE_LABELS[idType])}
        onSave={handleChange}
        canSave={status !== "rejected" || !!reason.trim()}
        size={pages.length > 1 ? "lg" : "md"}
      >
        {pages.length > 0 ? (
          <div className={pages.length > 1 ? "grid gap-3 sm:grid-cols-2" : ""}>
            {pages.map((p, i) => (
              <DocumentPreview
                key={p.caption}
                url={signedUrls[i]}
                kind={fileKind(p.url)}
                loading={loadingUrls}
                caption={p.caption}
                empty={`${p.caption} non envoyé`}
              />
            ))}
          </div>
        ) : (
          <DocumentPreview url={null} empty="Aucune pièce d'identité envoyée" />
        )}

        <FactList
          items={[
            { label: "Date de naissance", value: frDate(row.original.birthday) },
            !["residence_permit"].includes(idType) && selectedNationality
              ? { label: "Nationalité", value: `${selectedNationality.flag} ${selectedNationality.name}` }
              : null,
          ]}
        />

        <div className="flex flex-col gap-4">
          {idType === "residence_permit" && (
            <ReviewField
              label="Nationalité"
              htmlFor={`nat-${row.original.id}`}
              hint={
                loadingNationalities
                  ? "Recherche…"
                  : selectedNationality
                    ? `Sélectionnée : ${selectedNationality.flag} ${selectedNationality.name}`
                    : "Tapez au moins 3 lettres."
              }
            >
              <div className="relative">
                <input
                  id={`nat-${row.original.id}`}
                  type="text"
                  autoComplete="off"
                  className={reviewInputClass}
                  value={nationalityQuery}
                  onChange={(e) => handleNationalityChange(e.target.value)}
                />
                {nationalitySuggestions.length > 0 && (
                  <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-52 overflow-auto rounded-xl border bg-popover p-1 shadow-lg">
                    {nationalitySuggestions.map((c) => (
                      <li key={c.code}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted"
                          onClick={() => handleSelectNationality(c)}
                        >
                          <span>{c.flag}</span>
                          <span>{c.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </ReviewField>
          )}
          <ReviewField
            label="Valable jusqu'au"
            htmlFor={`validity-${row.original.id}`}
            hint={expired ? "Cette pièce est expirée." : undefined}
          >
            <input
              id={`validity-${row.original.id}`}
              type="date"
              className={`${reviewInputClass} ${expired ? "border-red-500/60 text-red-600 dark:text-red-400" : ""}`}
              value={validityDate ?? ""}
              onChange={(e) => setValidityDate(e.target.value)}
            />
          </ReviewField>
        </div>

        <DecisionPicker
          value={status}
          onChange={setStatus}
          options={documentDecisions({ feminine: true })}
          current={row.original.id_verification_status}
        />
        {status === "rejected" && (
          <ReasonField
            label="Motif du refus"
            value={reason}
            onChange={setReason}
            placeholder="Expliquer au candidat ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
            required
          />
        )}
      </ReviewContent>
    </Dialog>
  );
}

const PRO_DOC_KIND = {
  user_cnaps_cards: "Carte professionnelle CNAPS",
  user_diplomas: "Diplôme",
  user_certifications: "Certification",
};

function DocumentStatusDialog({ doc, tableName, ownerName, onUpdated, open, onOpenChange }) {
  const [status, setStatus] = useState(doc.status);
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (!open) return;
    setStatus(doc.status);
    setReason(doc.rejection_reason ?? "");
  }, [open, doc.status, doc.rejection_reason]);
  const [signedUrl, setSignedUrl] = useState("");
  const [loadingUrl, setLoadingUrl] = useState(false);

  useEffect(() => {
    if (open && doc.document_url) {
      setLoadingUrl(true);
      getSignedUrl(doc.document_url).then((url) => {
        setSignedUrl(url);
        setLoadingUrl(false);
      });
    }
    if (!open) setSignedUrl("");
  }, [open, doc.document_url]);

  // SSIAP : dernière attestation de recyclage / remise à niveau ; SST : dernier MAC (même bucket)
  const [renewalUrl, setRenewalUrl] = useState("");
  useEffect(() => {
    if (open && doc.renewal_document_url) getSignedUrl(doc.renewal_document_url).then(setRenewalUrl);
    if (!open) setRenewalUrl("");
  }, [open, doc.renewal_document_url]);
  // H0B0 : titre d'habilitation d'un employeur (facultatif)
  const [employerUrl, setEmployerUrl] = useState("");
  useEffect(() => {
    if (open && doc.employer_title_url) getSignedUrl(doc.employer_title_url).then(setEmployerUrl);
    if (!open) setEmployerUrl("");
  }, [open, doc.employer_title_url]);
  const hobo = tableName === "user_certifications" && isHoboCertification(doc.type) ? hoboInfo(doc) : null;
  const ssiap = tableName === "user_diplomas" && isSsiapDiploma(doc.type);
  const sst = tableName === "user_certifications" && isSstCertification(doc.type);
  const advice = ssiap ? ssiapAdvice(doc.expires_at, doc.ssiap_hours) : sst ? sstAdvice(doc.expires_at) : null;
  const hoursAnswer = SSIAP_HOURS_OPTIONS.find((o) => o.key === doc.ssiap_hours)?.label;

  const handleUpdate = async () => {
    const rejectionReason = status === "rejected" ? reason.trim() || null : null;
    // Motif gardé sur le document (migration 20270131090000) ; avant elle, statut seul
    let { error } = await supabase
      .from(tableName)
      .update({ status, rejection_reason: rejectionReason })
      .eq("id", doc.id);
    if (error && (error.code === "PGRST204" || String(error.message).includes("rejection_reason")))
      ({ error } = await supabase.from(tableName).update({ status }).eq("id", doc.id));
    if (error) {
      toast.error("Erreur lors de la mise à jour");
      return;
    }
    toast.success("Statut mis à jour !");
    if (status !== doc.status)
      await sendDocumentStatusNotification({ doc, tableName, newStatus: status, reason: rejectionReason ?? undefined });
    onOpenChange(false);
    onUpdated({ ...doc, status, rejection_reason: rejectionReason });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ReviewContent
        icon={FileText}
        title={
          hobo
            ? hobo.title
            : doc.type
              ? docDisplayLabel({ _category: PRO_DOC_CATEGORY[tableName], type: doc.type })
              : PRO_DOC_KIND[tableName] || "Document"
        }
        subtitle={joinParts(ownerName, PRO_DOC_KIND[tableName])}
        onSave={handleUpdate}
        canSave={status !== "rejected" || !!reason.trim()}
      >
        {doc.status === "rejected" && doc.rejection_reason && (
          <ReviewNote tone="warning">Motif du refus envoyé : {doc.rejection_reason}</ReviewNote>
        )}
        <DocumentPreview url={signedUrl} kind={fileKind(doc.document_url)} loading={loadingUrl} />
        <FactList
          items={[
            doc.number ? { label: "Numéro", value: doc.number } : null,
            hobo ? null : expiryFact(doc.expires_at),
            doc.obtained_at ? { label: "Obtenu le", value: frDate(doc.obtained_at) } : null,
            doc.issued_at && !hobo ? { label: "Délivré le", value: frDate(doc.issued_at) } : null,
            hobo && doc.issued_at ? { label: "Fin de formation", value: frDate(doc.issued_at) } : null,
            hobo?.recycle
              ? { label: "Recyclage conseillé", value: hobo.recycle.replace("Recyclage conseillé le ", "") }
              : null,
            hoursAnswer ? { label: "1 607 h sur 36 mois", value: hoursAnswer } : null,
          ]}
        />
        {(ssiap || sst) && doc.renewal_document_url && (
          <DocumentPreview
            url={renewalUrl}
            kind={fileKind(doc.renewal_document_url)}
            loading={!renewalUrl}
            caption={`${sst ? "MAC SST" : (renewalTypeLabel(doc.renewal_type) ?? "Attestation")} du ${frDate(doc.renewal_date)}`}
          />
        )}
        {hobo && doc.employer_title_url && (
          <DocumentPreview
            url={employerUrl}
            kind={fileKind(doc.employer_title_url)}
            loading={!employerUrl}
            caption="Titre d'habilitation délivré par un employeur"
          />
        )}
        {hobo && <ReviewNote tone="info">Formation H0B0 : {HOBO_EMPLOYER_NOTE.toLowerCase()}.</ReviewNote>}
        {sst && doc.issued_at && !doc.renewal_document_url && sstNeedsMac(doc.issued_at) && (
          <ReviewNote tone="warning">Certificat de plus de 2 ans envoyé sans attestation de MAC SST.</ReviewNote>
        )}
        {ssiap && doc.obtained_at && !doc.renewal_document_url && needsRenewalProof(doc.obtained_at) && (
          <ReviewNote tone="warning">
            Diplôme de plus de 3 ans envoyé sans attestation de recyclage ou de remise à niveau.
          </ReviewNote>
        )}
        {advice && (
          <ReviewNote tone={advice.tone === "info" ? "info" : "warning"}>
            {advice.label}. {advice.detail}
          </ReviewNote>
        )}
        <DecisionPicker
          value={status}
          onChange={setStatus}
          options={documentDecisions({ feminine: tableName !== "user_diplomas" })}
          current={doc.status}
        />
        {status === "rejected" && (
          <ReasonField
            label="Motif du refus"
            value={reason}
            onChange={setReason}
            placeholder="Expliquer au candidat ce qui ne va pas (envoyé dans la notification et l'e-mail)…"
            required
          />
        )}
      </ReviewContent>
    </Dialog>
  );
}

const DOC_ROW_LABELS = { pending: "À vérifier", verified: "Validé", rejected: "Refusé" };

/** Ligne d'un document dans la liste groupée du panneau. */
function DocRow({ doc, tableName, onClick }) {
  const expiry = expiryFact(doc.expires_at);
  const meta = [
    doc.status === "rejected" && doc.rejection_reason ? `Refusé : ${doc.rejection_reason}` : null,
    doc.number ? `N° ${doc.number}` : null,
    expiry ? `${expiry.label} ${expiry.value}` : null,
    !expiry && doc.obtained_at ? `Obtenu le ${frDate(doc.obtained_at)}` : null,
  ].filter(Boolean);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors duration-200 hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <FileText className="size-4.5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-sm">
          {doc.type ? docDisplayLabel({ _category: PRO_DOC_CATEGORY[tableName], type: doc.type }) : "Document"}
        </span>
        {meta.length > 0 && (
          <span
            className={`block truncate text-xs ${expiry?.tone === "danger" ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
          >
            {meta.join(" · ")}
          </span>
        )}
      </span>
      <StatusChip
        status={doc.status in DOC_ROW_LABELS ? doc.status : "none"}
        label={DOC_ROW_LABELS[doc.status] ?? "Non vérifié"}
      />
    </button>
  );
}

function computeSummary(data) {
  if (!data || data.length === 0) return null;
  const s = { verified: 0, pending: 0, rejected: 0 };
  data.forEach((d) => {
    if (s[d.status] !== undefined) s[d.status]++;
  });
  return s;
}

/** Résumé des documents en toutes lettres, pour le panneau de détail. */
function DocCounts({ summary, loading }) {
  if (loading) return <span className="h-4 w-16 animate-pulse rounded-full bg-muted" />;
  if (!summary) return <span className="text-muted-foreground text-sm">Aucun</span>;
  return (
    <span className="flex items-center gap-1.5">
      {summary.pending > 0 && <StatusChipStatic status="pending" label={`${summary.pending} à vérifier`} />}
      {summary.rejected > 0 && (
        <StatusChipStatic status="rejected" label={`${summary.rejected} refusé${summary.rejected > 1 ? "s" : ""}`} />
      )}
      {summary.verified > 0 && (
        <StatusChipStatic status="verified" label={`${summary.verified} validé${summary.verified > 1 ? "s" : ""}`} />
      )}
    </span>
  );
}

function StatusChipStatic({ status, label }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 font-medium text-xs ${CHIP_TONES[status] ?? CHIP_TONES.none}`}
    >
      {label}
    </span>
  );
}

function DocStatusSummary({ summary, loading }) {
  if (loading) {
    return <span className="ml-1 h-1.5 w-1.5 animate-pulse rounded-full bg-gray-300" />;
  }
  if (!summary) {
    return <span className="ml-1 text-muted-foreground text-xs">—</span>;
  }
  return (
    <span className="ml-1 flex items-center gap-1">
      {summary.verified > 0 && (
        <span className="flex items-center gap-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
          <span className="font-medium text-green-700 text-xs dark:text-green-400">{summary.verified}</span>
        </span>
      )}
      {summary.pending > 0 && (
        <span className="flex items-center gap-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-yellow-400" />
          <span className="font-medium text-xs text-yellow-600 dark:text-yellow-400">{summary.pending}</span>
        </span>
      )}
      {summary.rejected > 0 && (
        <span className="flex items-center gap-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          <span className="font-medium text-red-600 text-xs dark:text-red-400">{summary.rejected}</span>
        </span>
      )}
    </span>
  );
}

export function UserDocumentsSheet({ userId, tableName, typeLabel, badgeLabel, variant, onChange, ownerName }) {
  const [open, setOpen] = useState(false);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [statusSummary, setStatusSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Fetch léger au montage pour afficher le résumé dans le badge du tableau
  useEffect(() => {
    supabase
      .from(tableName)
      .select("id, status")
      .eq("user_id", userId)
      .then(({ data }) => {
        setStatusSummary(computeSummary(data));
        setSummaryLoading(false);
      });
  }, [userId, tableName]);

  // Sync le résumé quand les docs complets sont chargés (sheet ouverte)
  useEffect(() => {
    if (docs.length > 0) {
      setStatusSummary(computeSummary(docs));
    }
  }, [docs]);

  useEffect(() => {
    if (open) {
      setLoading(true);
      supabase
        .from(tableName)
        .select("*")
        .eq("user_id", userId)
        .then(({ data }) => {
          setDocs(data || []);
          setLoading(false);
        });
    }
  }, [open, userId, tableName]);

  return (
    <>
      {variant === "row" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors duration-200 hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
        >
          <span className="flex-1 text-sm">{typeLabel}</span>
          <DocCounts summary={statusSummary} loading={summaryLoading} />
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className="focus:outline-none" onClick={() => setOpen(true)}>
          <Badge variant="outline" className="inline-flex cursor-pointer items-center gap-1.5">
            {badgeLabel}
            <DocStatusSummary summary={statusSummary} loading={summaryLoading} />
          </Badge>
        </button>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
          <SheetHeader className="gap-0.5 px-6 pt-6 pb-4">
            <SheetTitle className="font-semibold text-[17px] tracking-tight">{typeLabel}</SheetTitle>
            <SheetDescription>
              {[ownerName, loading ? null : `${docs.length} document${docs.length > 1 ? "s" : ""}`]
                .filter(Boolean)
                .join(" · ")}
            </SheetDescription>
          </SheetHeader>

          <div className="px-6 pb-6">
            {loading ? (
              <div className="h-32 animate-pulse rounded-2xl bg-muted" />
            ) : docs.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-muted/50 py-14 text-muted-foreground text-sm">
                <FileText className="size-7 opacity-40" aria-hidden="true" />
                Aucun document envoyé
              </div>
            ) : (
              <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-card">
                {docs.map((doc) => (
                  <DocRow key={doc.id} doc={doc} tableName={tableName} onClick={() => setSelectedDoc(doc)} />
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {selectedDoc && (
        <DocumentStatusDialog
          doc={selectedDoc}
          tableName={tableName}
          ownerName={ownerName}
          open={!!selectedDoc}
          onOpenChange={(v) => {
            if (!v) setSelectedDoc(null);
          }}
          onUpdated={(updated) => {
            setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
            setSelectedDoc(null);
            onChange?.();
          }}
        />
      )}
    </>
  );
}

export const dashboardColumns = [
  {
    accessorKey: "avatar_url",
    header: "Avatar",
    cell: ({ row }) => (
      <AvatarWithFallback
        url={row.original.avatar_url}
        firstname={row.original.firstname}
        lastname={row.original.lastname}
      />
    ),
  },
  {
    id: "fullname",
    header: "Nom & Prénom",
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-2">
        {`${row.original.lastname || ""} ${row.original.firstname || ""}`}
        {/* Débutant : vérifier l'identité seulement, pas de carte pro attendue */}
        {row.original.is_beginner && (
          <Badge
            variant="outline"
            className="border-emerald-500/40 text-emerald-600 text-xs"
            title="Débute dans la sécurité : pas de carte pro ni de diplôme attendu"
          >
            Débutant
          </Badge>
        )}
      </span>
    ),
  },
  // {
  // 	accessorKey: "email",
  // 	header: "Email",
  // },
  {
    id: "city_postcode",
    header: "Ville",
    cell: ({ row }) =>
      `${row.original.city || ""} ${row.original.department_code ? `(${row.original.department_code})` : ""}`,
  },
  {
    accessorKey: "gender",
    header: "Genre",
  },
  {
    accessorKey: "profile_status",
    header: "Statut du profil",
    cell: ({ row, table }) => {
      const updateRowStatus = (newStatus) => {
        row.original.profile_status = newStatus;
        if (table.options.data) {
          table.options.data = table.options.data.map((r) =>
            r.id === row.original.id ? { ...r, profile_status: newStatus } : r,
          );
        }
      };
      return <StatusModal row={row} updateRowStatus={updateRowStatus} />;
    },
  },
  {
    accessorKey: "id_verification_status",
    header: "ID vérif. status",
    cell: ({ row }) => {
      return !row.original.id_type ? (
        <Badge variant="outline" className="inline-flex cursor-default items-center gap-2 text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
          Aucun document envoyé
        </Badge>
      ) : (
        <IdVerificationModal row={row} />
      );
    },
  },
  {
    accessorKey: "social_security_verification_status",
    header: "Sécu vérif. status",
    cell: ({ row }) => {
      return !row.original.social_security_verification_status ? (
        <Badge variant="outline" className="inline-flex cursor-default items-center gap-2 text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
          Aucun document envoyé
        </Badge>
      ) : (
        <SocialSecurityModal row={row} />
      );
    },
  },
  // {
  // 	accessorKey: "id",
  // 	header: "ID",
  // },
  {
    id: "cnaps",
    header: "CNAPS",
    cell: ({ row }) => (
      <UserDocumentsSheet
        userId={row.original.id}
        tableName="user_cnaps_cards"
        typeLabel="Cartes CNAPS"
        badgeLabel="CNAPS"
      />
    ),
    enableSorting: false,
  },
  {
    id: "diplomas",
    header: "Diplômes",
    cell: ({ row }) => (
      <UserDocumentsSheet
        userId={row.original.id}
        tableName="user_diplomas"
        typeLabel="Diplômes"
        badgeLabel="Diplômes"
      />
    ),
    enableSorting: false,
  },
  {
    id: "certifications",
    header: "Certifications",
    cell: ({ row }) => (
      <UserDocumentsSheet
        userId={row.original.id}
        tableName="user_certifications"
        typeLabel="Certifications"
        badgeLabel="Certifs"
      />
    ),
    enableSorting: false,
  },
  {
    id: "signature_status",
    accessorKey: "signature_status",
    header: "Signature",
    cell: ({ row }) => {
      const status = row.original.signature_status;
      if (!status) {
        return (
          <Badge variant="outline" className="inline-flex cursor-default items-center gap-2 text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
            Aucune signature
          </Badge>
        );
      }
      const config = {
        pending: { dot: "bg-yellow-400", label: "En attente" },
        verified: { dot: "bg-green-500", label: "Vérifiée" },
        rejected: { dot: "bg-red-500", label: "Refusée" },
      };
      const { dot, label } = config[status] ?? {
        dot: "bg-gray-400",
        label: status,
      };
      return (
        <button
          type="button"
          className="focus:outline-none"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent("openSignatureDialog", {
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
    enableSorting: false,
  },
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          if (typeof window !== "undefined") {
            const event = new CustomEvent("openProfileDrawer", {
              detail: row.original,
            });
            window.dispatchEvent(event);
          }
        }}
      >
        <Pencil className="h-4 w-4" />
      </Button>
    ),
    enableSorting: false,
  },
];
