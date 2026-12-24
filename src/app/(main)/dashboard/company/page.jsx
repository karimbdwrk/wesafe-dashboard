"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Smartphone,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { LogoUploader } from "@/app/(main)/dashboard/_components/logo-uploader";
import {
  EmptyState,
  FormActions,
  FormSection,
  PageHeader,
  PageSkeleton,
  StatusBanner,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { AddressField, addressLabel } from "@/app/(main)/dashboard/centre/_components/address-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isFrenchMobile, LEGAL_FORMS, mobileForDb, mobileFromDb } from "@/lib/company-info";
import { formatPhone } from "@/lib/phone";
import { openStorageFile } from "@/lib/storage/signed-url";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";

const COMPANY_STATUS = {
  active: { label: "Active", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  pending: { label: "En attente de validation", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  rejected: { label: "Refusée", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
  suspended: { label: "Suspendue", className: "bg-muted text-muted-foreground" },
};

const DOC_STATUS = {
  verified: { label: "Vérifié", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  pending: { label: "En attente", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  rejected: { label: "Refusé", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
  missing: { label: "Non envoyé", className: "bg-muted text-muted-foreground" },
};

const DOC_ICON = {
  verified: { icon: CheckCircle2, className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  pending: { icon: Clock, className: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  rejected: { icon: XCircle, className: "bg-destructive/10 text-destructive" },
  missing: { icon: AlertCircle, className: "bg-primary/10 text-primary" },
};

const PLAN_LABEL = { standard: "Standard", standard_plus: "Standard+", premium: "Premium" };

/** Bandeau d'état du compte entreprise (rien quand le compte est actif). */
function companyBanner(company) {
  switch (company.company_status) {
    case "pending":
      return company.kbis_url
        ? {
            tone: "warning",
            title: "Compte en cours de vérification",
            message:
              "Notre équipe vérifie votre KBIS. Vous pourrez publier des offres dès l'activation de votre compte.",
          }
        : {
            tone: "info",
            title: "Envoyez votre KBIS",
            message: "Notre équipe en a besoin pour activer votre compte et vous permettre de publier des offres.",
          };
    case "rejected":
      return {
        tone: "danger",
        title: "Compte refusé",
        message: company.reject_message || "Votre compte n'a pas été validé. Contactez le support pour en savoir plus.",
      };
    case "suspended":
      return {
        tone: "muted",
        title: "Compte suspendu",
        message: "Vos offres ne sont plus visibles. Contactez le support.",
      };
    default:
      return null;
  }
}

function formatSiret(value) {
  const digits = (value ?? "").replace(/\D/g, "").slice(0, 14);
  return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{0,5})$/, (_, a, b, c, d) => [a, b, c, d].filter(Boolean).join(" "));
}

/** Ligne de document : pastille d'état, titre, statut, contenu propre au document. */
function DocumentRow({ title, description, status, children }) {
  const key = status ?? "missing";
  const { icon: Icon, className } = DOC_ICON[key] ?? DOC_ICON.missing;
  return (
    <li className="flex items-start gap-3.5 py-4 first:pt-0 last:pb-0">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-full ${className}`}
        aria-hidden="true"
      >
        <Icon className="size-[1.125rem]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-medium text-[0.9375rem] tracking-[-0.005em]">{title}</h3>
            <StatusPill map={DOC_STATUS} status={key} />
          </div>
          <p className="text-muted-foreground text-sm">{description}</p>
        </div>
        {children}
      </div>
    </li>
  );
}

/** KBIS + SIRET : envoyé depuis le site (bucket pro-documents), vérifié par l'équipe. */
function KbisRow({ company, onUpdate }) {
  const [uploading, setUploading] = useState(false);
  const [siret, setSiret] = useState(formatSiret(company?.siret));
  const inputRef = useRef(null);

  const status = company?.kbis_verification_status;
  const url = company?.kbis_url;
  const isVerified = status === "verified";

  useEffect(() => {
    setSiret(formatSiret(company?.siret));
  }, [company?.siret]);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file || !company?.id) return;
    e.target.value = "";

    const rawSiret = siret.replace(/\D/g, "");
    if (rawSiret.length > 0 && rawSiret.length !== 14) {
      toast.error("Le numéro SIRET doit comporter 14 chiffres.");
      return;
    }

    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${company.id}/kbis-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage.from("pro-documents").upload(path, file, { upsert: true });
    if (uploadError) {
      toast.error("Envoi impossible", { description: uploadError.message });
      setUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage.from("pro-documents").getPublicUrl(path);
    const payload = {
      kbis_url: urlData.publicUrl,
      kbis_verification_status: "pending",
      ...(rawSiret.length === 14 ? { siret: rawSiret } : {}),
    };
    const { error: updateError } = await supabase.from("companies").update(payload).eq("id", company.id);
    if (updateError) {
      toast.error("Erreur lors de la mise à jour", { description: updateError.message });
    } else {
      toast.success("KBIS envoyé", { description: "Il sera vérifié par notre équipe." });
      onUpdate(payload);
    }
    setUploading(false);
  }

  return (
    <DocumentRow
      title="Extrait KBIS"
      description="Atteste l'existence de votre entreprise. PDF ou image, de moins de 3 mois."
      status={status}
    >
      {status === "rejected" && company?.reject_message && (
        <p className="rounded-xl bg-destructive/8 p-3 text-destructive text-sm">
          <span className="font-medium">Motif du refus : </span>
          {company.reject_message}
        </p>
      )}
      <div className="flex flex-col gap-1.5 sm:max-w-xs">
        <Label htmlFor="siret">Numéro SIRET</Label>
        <Input
          id="siret"
          value={siret}
          onChange={(e) => setSiret(formatSiret(e.target.value))}
          placeholder="000 000 000 00000"
          disabled={isVerified}
          inputMode="numeric"
          className="tabular-nums"
          maxLength={17}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {url && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => openStorageFile(url, "Extrait K-BIS")}
          >
            <FileText className="mr-1.5 size-3.5" aria-hidden="true" />
            Voir le document
          </Button>
        )}
        {!isVerified && (
          <>
            <input
              type="file"
              accept="application/pdf,image/*"
              ref={inputRef}
              className="sr-only"
              tabIndex={-1}
              onChange={handleFileChange}
            />
            <Button
              type="button"
              size="sm"
              variant={url ? "outline" : "default"}
              className="rounded-full"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
              )}
              {uploading ? "Envoi…" : url ? "Remplacer" : "Envoyer le KBIS"}
            </Button>
          </>
        )}
      </div>
      {isVerified && (
        <p className="text-muted-foreground text-xs">
          Document et SIRET validés : contactez le support pour les modifier.
        </p>
      )}
    </DocumentRow>
  );
}

/** Signature et tampon : déposés depuis l'app mobile uniquement. */
function AppOnlyRow({ title, description, status }) {
  return (
    <DocumentRow title={title} description={description} status={status}>
      {status !== "verified" && (
        <p className="flex items-start gap-2 text-muted-foreground text-sm">
          <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            À déposer depuis l&apos;app WeSafe :{" "}
            <span className="font-medium text-foreground">Mon profil → Documents</span>.
          </span>
        </p>
      )}
    </DocumentRow>
  );
}

function Optional() {
  return <span className="font-normal text-muted-foreground">(facultatif)</span>;
}

/** Champs du formulaire à partir de la ligne companies. */
function formFromCompany(c) {
  return {
    name: c.name ?? "",
    email: c.email ?? "",
    description: c.description ?? "",
    phone: formatPhone(mobileFromDb(c.phone)),
    legal_form: c.legal_form ?? "",
    legal_representative_lastname: c.legal_representative_lastname ?? "",
    legal_representative_firstname: c.legal_representative_firstname ?? "",
    address_complement: c.address_complement ?? "",
  };
}

/** Siège au format du champ adresse (companies n'a que rue, code postal et ville). */
const addressFromCompany = (c) =>
  c.street || c.city ? { street: c.street, postcode: c.postcode, city: c.city } : null;

function AccountItem({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-medium text-sm">{children}</dd>
    </div>
  );
}

export default function CompanyPage() {
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [addressQuery, setAddressQuery] = useState("");

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setLoading(false);

      const { data } = await supabase.from("companies").select("*").eq("id", user.id).maybeSingle();
      if (data) {
        setCompany(data);
        setForm(formFromCompany(data));
        setAddress(addressFromCompany(data));
        setAddressQuery(addressLabel(addressFromCompany(data)));
      }
      setLoading(false);
    }
    init();
  }, []);

  if (loading) return <PageSkeleton />;

  if (!company || !form) {
    return <EmptyState icon={Building2} title="Entreprise introuvable" />;
  }

  const savedAddress = addressFromCompany(company);
  const dirty =
    JSON.stringify(form) !== JSON.stringify(formFromCompany(company)) ||
    addressLabel(address) !== addressLabel(savedAddress) ||
    (!address && addressQuery.trim() !== "" && !savedAddress);
  const banner = companyBanner(company);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSaveInfo(e) {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Le nom de l'entreprise est obligatoire.");
    const phoneDigits = form.phone.replace(/\D/g, "");
    // Un numéro déjà enregistré (ancien compte) reste accepté tel quel ; un nouveau doit être un mobile
    const phoneChanged = phoneDigits !== mobileFromDb(company.phone);
    if (phoneDigits && phoneChanged && !isFrenchMobile(phoneDigits)) {
      return toast.error("Saisissez un numéro de mobile (06 ou 07).");
    }
    if (!address && addressQuery.trim()) return toast.error("Choisissez l'adresse du siège dans la liste.");
    setSaving(true);
    // companies n'a ni département, ni région, ni coordonnées : une colonne inconnue ferait échouer l'enregistrement
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      description: form.description.trim(),
      phone: phoneDigits ? (phoneChanged ? mobileForDb(phoneDigits) : company.phone) : null,
      legal_form: form.legal_form || null,
      legal_representative_lastname: form.legal_representative_lastname.trim() || null,
      legal_representative_firstname: form.legal_representative_firstname.trim() || null,
      street: address?.street ?? null,
      postcode: address?.postcode ?? null,
      city: address?.city ?? null,
      address_complement: address ? form.address_complement.trim() || null : null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("companies").update(payload).eq("id", company.id);
    setSaving(false);
    if (error) return toast.error("Erreur lors de l'enregistrement", { description: error.message });
    toast.success("Informations enregistrées.");
    const next = { ...company, ...payload };
    setCompany(next);
    setForm(formFromCompany(next));
    logActivity(company.id, "company_profile_update");
  }

  return (
    <form onSubmit={handleSaveInfo} className="flex flex-col gap-8">
      <PageHeader
        title="Mon entreprise"
        description="Ces informations apparaissent sur vos offres et vos contrats."
        meta={<StatusPill map={COMPANY_STATUS} status={company.company_status ?? "pending"} />}
      />

      {banner && <StatusBanner banner={banner} />}

      <div className="flex flex-col gap-8">
        <FormSection title="Logo" description="Affiché sur vos offres et vos contrats.">
          <div className="flex items-center gap-5">
            <LogoUploader
              table="companies"
              owner={company}
              title="Logo de l'entreprise"
              note="Utilisez une image nette, de préférence sur fond blanc. Le logo apparaît sur vos offres et vos contrats."
              onUploaded={(url) => {
                setCompany((c) => ({ ...c, logo_url: url }));
                logActivity(company.id, "company_logo_upload");
              }}
            />
            <p className="max-w-xs text-muted-foreground text-sm leading-relaxed">
              Image nette, de préférence sur fond blanc. Cliquez sur le logo pour le changer.
            </p>
          </div>
        </FormSection>

        <FormSection title="Informations" description="Le nom et le texte que voient les candidats.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">Nom de l&apos;entreprise</Label>
              <Input id="name" value={form.name} onChange={set("name")} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email de contact</Label>
              <Input id="email" type="email" value={form.email} onChange={set("email")} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              rows={5}
              value={form.description}
              onChange={set("description")}
              placeholder="Décrivez votre entreprise, vos activités, votre secteur…"
            />
          </div>
        </FormSection>

        <FormSection
          title="Contact et représentant légal"
          description="Utilisés pour vos contrats et par notre équipe."
        >
          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="phone">
              Mobile <Optional />
            </Label>
            <PhoneInput
              id="phone"
              autoComplete="tel"
              placeholder="06 12 34 56 78"
              value={form.phone}
              onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="legal-lastname">Nom du représentant légal</Label>
              <Input
                id="legal-lastname"
                autoComplete="family-name"
                value={form.legal_representative_lastname}
                onChange={set("legal_representative_lastname")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="legal-firstname">Prénom</Label>
              <Input
                id="legal-firstname"
                autoComplete="given-name"
                value={form.legal_representative_firstname}
                onChange={set("legal_representative_firstname")}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="legal-form">
              Forme juridique <Optional />
            </Label>
            <Select value={form.legal_form} onValueChange={(v) => setForm((f) => ({ ...f, legal_form: v }))}>
              <SelectTrigger id="legal-form" className="w-full">
                <SelectValue placeholder="Choisir">{form.legal_form || undefined}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {LEGAL_FORMS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </FormSection>

        <FormSection title="Siège social" description="Facultatif. Videz le champ pour retirer l'adresse.">
          <AddressField
            value={address}
            onChange={setAddress}
            onQueryChange={setAddressQuery}
            complement={form.address_complement}
            onComplementChange={(v) => setForm((f) => ({ ...f, address_complement: v }))}
          />
        </FormSection>

        <FormSection
          title="Documents officiels"
          description="Vérifiés par notre équipe avant la validation de votre compte."
        >
          <ul className="flex flex-col divide-y divide-border/60">
            <KbisRow company={company} onUpdate={(payload) => setCompany((prev) => ({ ...prev, ...payload }))} />
            <AppOnlyRow
              title="Signature"
              description="Signature manuscrite du représentant légal."
              status={company.signature_status}
            />
            <AppOnlyRow
              title="Tampon de l'entreprise"
              description="Apposé sur vos documents contractuels."
              status={company.stamp_status}
            />
          </ul>
        </FormSection>

        <FormSection title="Compte">
          <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
            <AccountItem label="Abonnement">
              <Link href="/dashboard/billing" className="text-primary underline-offset-4 hover:underline">
                {PLAN_LABEL[company.subscription_status] ?? "Standard"}
              </Link>
            </AccountItem>
            <AccountItem label="Crédits Last Minute">
              <span className="tabular-nums">{company.last_minute_credits ?? 0}</span>
            </AccountItem>
            {company.created_at && (
              <AccountItem label="Membre depuis">
                {new Date(company.created_at).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </AccountItem>
            )}
          </dl>
        </FormSection>
      </div>

      <FormActions status={dirty ? "Modifications non enregistrées" : "À jour"}>
        <Button type="submit" className="rounded-full" disabled={saving || !dirty}>
          {saving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
          Enregistrer
        </Button>
      </FormActions>
    </form>
  );
}
