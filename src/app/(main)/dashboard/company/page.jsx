"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { BadgeCheck, Building2, Check, Clock, ExternalLink, Loader2, Mail, MapPin, Phone, X } from "lucide-react";
import { toast } from "sonner";

import { LogoUploader } from "@/app/(main)/dashboard/_components/logo-uploader";
import {
  EmptyState,
  FormActions,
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
import { hasVerifiedBadge } from "@/lib/company-plans";
import { formatPhone } from "@/lib/phone";
import { companyPath, isPublicCompany } from "@/lib/public-paths";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { capitalizeFirst, capitalizeSentences, formatInput, formatName } from "@/lib/text-case";

import {
  COMPANY_STATUS,
  companyBanner,
  companyDocuments,
  DOC_STATUS,
  formatSiret,
  PLAN_LABEL,
} from "./_components/company-docs";

/*
 * « Mon entreprise » : identité et informations modifiables (les justificatifs
 * sont dans « Mes documents », /dashboard/company/documents).
 */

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

/** Carte de formulaire : titre et description en tête, champs dessous. */
function Card({ title, description, children }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
      <div>
        <h2 className="font-semibold tracking-[-0.01em]">{title}</h2>
        {description && <p className="mt-0.5 text-muted-foreground text-sm">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const DOC_MARK = {
  verified: { icon: Check, className: "bg-emerald-500 text-white" },
  pending: { icon: Clock, className: "bg-amber-500 text-white" },
  rejected: { icon: X, className: "bg-red-500 text-white" },
  missing: { icon: null, className: "border-2 border-muted-foreground/30 border-dashed" },
};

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
  const docs = companyDocuments(company);
  const docsToDo = docs.filter((d) => d.status === "missing" || d.status === "rejected").length;
  const plan = company.subscription_status ?? "standard";
  const contact = [company.email, company.phone, company.city].filter(Boolean);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Majuscules automatiques pendant la saisie (src/lib/text-case.js), curseur conservé
  const setCased = (key, transform) => (e) => formatInput(e, transform, (v) => setForm((f) => ({ ...f, [key]: v })));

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
      name: capitalizeFirst(form.name.trim()),
      email: form.email.trim(),
      description: capitalizeSentences(form.description.trim()),
      phone: phoneDigits ? (phoneChanged ? mobileForDb(phoneDigits) : company.phone) : null,
      legal_form: form.legal_form || null,
      legal_representative_lastname: formatName(form.legal_representative_lastname).trim() || null,
      legal_representative_firstname: formatName(form.legal_representative_firstname).trim() || null,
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
    <form onSubmit={handleSaveInfo} className="flex flex-col gap-6">
      <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-xs">
        <div
          className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/15 to-transparent"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:p-6">
          <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-end">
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
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">{company.name}</h1>
                {hasVerifiedBadge(company) && (
                  <BadgeCheck className="size-5 text-primary" aria-label="Entreprise vérifiée" />
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusPill map={COMPANY_STATUS} status={company.company_status ?? "pending"} />
                <Link
                  href="/dashboard/billing"
                  className="rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary text-xs transition-opacity hover:opacity-80"
                >
                  Formule {PLAN_LABEL[plan] ?? "Standard"}
                </Link>
              </div>
              {contact.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-sm">
                  {company.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="size-3.5" aria-hidden="true" />
                      {company.email}
                    </span>
                  )}
                  {company.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="size-3.5" aria-hidden="true" />
                      {formatPhone(mobileFromDb(company.phone))}
                    </span>
                  )}
                  {company.city && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {[company.postcode, company.city].filter(Boolean).join(" ")}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
          {isPublicCompany(company) && (
            <Button asChild variant="outline" className="shrink-0 rounded-full">
              <Link href={companyPath(company)} target="_blank">
                <ExternalLink className="mr-1.5 size-4" aria-hidden="true" />
                Ma page publique
              </Link>
            </Button>
          )}
        </div>
      </header>

      {banner && (
        <StatusBanner
          banner={banner}
          action={
            company.company_status === "pending" && (
              <Button asChild size="sm" className="shrink-0 rounded-full">
                <Link href="/dashboard/company/documents">
                  {company.kbis_url ? "Mes documents" : "Envoyer le K-BIS"}
                </Link>
              </Button>
            )
          }
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="Présentation"
            description="Le nom et le texte que voient les candidats sur vos offres et votre page."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Nom de l&apos;entreprise</Label>
                <Input
                  id="name"
                  autoCapitalize="words"
                  value={form.name}
                  onChange={setCased("name", capitalizeFirst)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email de contact</Label>
                <Input id="email" type="email" value={form.email} onChange={set("email")} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <Label htmlFor="description">Description</Label>
                <span className="text-muted-foreground text-xs tabular-nums">{form.description.length} caractères</span>
              </div>
              <Textarea
                id="description"
                rows={5}
                value={form.description}
                autoCapitalize="sentences"
                onChange={setCased("description", capitalizeSentences)}
                placeholder="Décrivez votre entreprise, vos activités, votre secteur…"
              />
              {form.description.trim().length < 50 && (
                <p className="text-muted-foreground text-xs">
                  Une présentation d&apos;au moins 50 caractères rend votre page visible sur les moteurs de recherche.
                </p>
              )}
            </div>
          </Card>

          <Card title="Contact et représentant légal" description="Utilisés pour vos contrats et par notre équipe.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="legal-lastname">Nom du représentant légal</Label>
                <Input
                  id="legal-lastname"
                  autoComplete="family-name"
                  value={form.legal_representative_lastname}
                  autoCapitalize="words"
                  onChange={setCased("legal_representative_lastname", formatName)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="legal-firstname">Prénom</Label>
                <Input
                  id="legal-firstname"
                  autoComplete="given-name"
                  value={form.legal_representative_firstname}
                  autoCapitalize="words"
                  onChange={setCased("legal_representative_firstname", formatName)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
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
              <div className="flex flex-col gap-1.5">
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
            </div>
          </Card>

          <Card title="Siège social" description="Facultatif. Videz le champ pour retirer l'adresse.">
            <AddressField
              value={address}
              onChange={setAddress}
              onQueryChange={setAddressQuery}
              complement={form.address_complement}
              onComplementChange={(v) => setForm((f) => ({ ...f, address_complement: v }))}
            />
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold tracking-[-0.01em]">Mes documents</h2>
              <Link
                href="/dashboard/company/documents"
                className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
              >
                {docsToDo ? "Compléter" : "Voir"}
              </Link>
            </div>
            <ul className="-mx-2 flex flex-col">
              {docs.map((d) => {
                const mark = DOC_MARK[d.status];
                const Icon = mark.icon;
                return (
                  <li key={d.key}>
                    <Link
                      href={`/dashboard/company/documents#${d.key}`}
                      className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className={`flex size-5 shrink-0 items-center justify-center rounded-full ${mark.className}`}
                        aria-hidden="true"
                      >
                        {Icon && <Icon className="size-3" strokeWidth={3} />}
                      </span>
                      <span className="flex-1">{d.short}</span>
                      <span className="text-muted-foreground text-xs">{DOC_STATUS[d.status].label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {company.siret && (
              <p className="border-border/60 border-t pt-3 text-muted-foreground text-xs">
                SIRET <span className="font-medium text-foreground tabular-nums">{formatSiret(company.siret)}</span>
              </p>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
            <h2 className="font-semibold tracking-[-0.01em]">Compte</h2>
            <dl className="flex flex-col gap-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Formule</dt>
                <dd>
                  <Link href="/dashboard/billing" className="font-medium text-primary hover:underline">
                    {PLAN_LABEL[plan] ?? "Standard"}
                  </Link>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Crédits Last Minute</dt>
                <dd className="font-medium tabular-nums">{company.last_minute_credits ?? 0}</dd>
              </div>
              {company.created_at && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Membre depuis</dt>
                  <dd className="font-medium">
                    {new Date(company.created_at).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </aside>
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
