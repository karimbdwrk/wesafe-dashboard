"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ExternalLink, Globe, Loader2, Lock, Mail, MapPin, Phone } from "lucide-react";
import { toast } from "sonner";

import { LogoUploader } from "@/app/(main)/dashboard/_components/logo-uploader";
import { FormActions, PageSkeleton, StatusBanner, StatusPill } from "@/app/(main)/dashboard/_components/space-ui";
import { DigitsInput } from "@/components/digits-input";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatPhone } from "@/lib/phone";
import { centerPath } from "@/lib/public-paths";
import { supabase } from "@/lib/supabase/supabaseClient";
import { capitalizeFirst, capitalizeSentences, formatInput } from "@/lib/text-case";
import { CENTER_DOCUMENTS, centerBanner, fetchMyCenter, formatNda, formatSiret } from "@/lib/training/center";
import { CENTER_PLAN_LABELS, CENTER_STATUS, errorMessage } from "@/lib/training/training";

import { AddressField } from "../_components/address-field";
import { centerDocStatus, DocChecklist } from "../_components/center-docs-ui";

/** Carte de formulaire : titre et description en tête, champs dessous (comme « Mon entreprise »). */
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

/** Lien web lisible (sans protocole ni barre finale). */
const prettyUrl = (url) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/*
 * Fiche du centre : en-tête d'identité (logo, statut, offre, page publique),
 * informations modifiables en cartes, résumé des documents légaux à côté.
 * SIRET/NDA figés une fois le centre vérifié.
 */
export default function CenterProfilePage() {
  const [center, setCenter] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    fetchMyCenter().then(({ center, documents }) => {
      setCenter(center);
      setDocuments(documents ?? []);
      const initialForm = {
        name: center?.name ?? "",
        description: center?.description ?? "",
        email: center?.email ?? "",
        phone: formatPhone(center?.phone ?? ""),
        website: center?.website ?? "",
        address_complement: center?.address_complement ?? "",
        siret: center?.siret ?? "",
        nda_number: center?.nda_number ?? "",
      };
      setForm(initialForm);
      const initialAddress =
        center?.street || center?.city
          ? {
              street: center.street,
              postcode: center.postcode,
              city: center.city,
              department_code: center.department_code,
              latitude: center.latitude,
              longitude: center.longitude,
            }
          : null;
      setAddress(initialAddress);
      setSaved(JSON.stringify([initialForm, initialAddress]));
    });
  }, []);

  if (!form) return <PageSkeleton />;

  // SIRET et NDA ont servi à la vérification : un centre vérifié passe par le support.
  const identityLocked = center?.status === "verified";
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Majuscules automatiques pendant la saisie (src/lib/text-case.js), curseur conservé
  const setCased = (key, transform) => (e) => formatInput(e, transform, (v) => setForm((f) => ({ ...f, [key]: v })));

  const dirty = JSON.stringify([form, address]) !== saved;
  const banner = centerBanner(center, documents);
  const docsToDo = CENTER_DOCUMENTS.filter((d) =>
    ["missing", "rejected", "expired"].includes(centerDocStatus(documents, d.code)),
  ).length;
  const plan = center?.subscription_status ?? "center_standard";
  const isPublic = center?.status === "verified";

  let formError = "";
  if (!form.name.trim()) formError = "Le nom du centre est obligatoire.";
  else if (!identityLocked && form.siret.length !== 14) formError = "Le SIRET doit comporter 14 chiffres.";
  else if (!identityLocked && form.nda_number.length !== 11) formError = "Le NDA doit comporter 11 chiffres.";
  else if (!address) formError = "Choisissez une adresse dans la liste.";

  async function handleSave(e) {
    e.preventDefault();
    if (formError) return toast.error(formError);
    setSaving(true);
    const payload = {
      name: capitalizeFirst(form.name.trim()),
      description: capitalizeSentences(form.description.trim()) || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      website: form.website.trim() || null,
      street: address.street ?? null,
      address_complement: form.address_complement.trim() || null,
      postcode: address.postcode ?? null,
      city: address.city ?? null,
      department_code: address.department_code ?? null,
      latitude: address.latitude ?? null,
      longitude: address.longitude ?? null,
      ...(identityLocked ? {} : { siret: form.siret, nda_number: form.nda_number }),
    };
    const { error } = await supabase.from("training_centers").update(payload).eq("id", center.id);
    setSaving(false);
    if (error) return toast.error(errorMessage(error, "Enregistrement impossible."));
    setCenter((c) => ({ ...c, ...payload }));
    setSaved(JSON.stringify([form, address]));
    toast.success("Fiche du centre enregistrée.");
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6">
      <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-xs">
        <div
          className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/15 to-transparent"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:p-6">
          <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-end">
            <LogoUploader
              table="training_centers"
              owner={center}
              title="Logo du centre"
              note="Utilisez une image nette, de préférence sur fond blanc. Le logo apparaît sur vos formations et sur la page publique de votre centre."
              onUploaded={(url) => setCenter((c) => ({ ...c, logo_url: url }))}
            />
            <div className="min-w-0">
              <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">
                {center?.name || "Mon centre"}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {center?.status && <StatusPill map={CENTER_STATUS} status={center.status} />}
                <Link
                  href="/dashboard/abonnement-centre"
                  className="rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary text-xs transition-opacity hover:opacity-80"
                >
                  Offre {CENTER_PLAN_LABELS[plan] ?? "Standard"}
                </Link>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-sm">
                {center?.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="size-3.5" aria-hidden="true" />
                    {center.email}
                  </span>
                )}
                {center?.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="size-3.5" aria-hidden="true" />
                    {formatPhone(center.phone)}
                  </span>
                )}
                {center?.city && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {[center.postcode, center.city].filter(Boolean).join(" ")}
                  </span>
                )}
                {center?.website && (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <Globe className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{prettyUrl(center.website)}</span>
                  </span>
                )}
              </p>
            </div>
          </div>
          {isPublic && (
            <Button asChild variant="outline" className="shrink-0 rounded-full">
              <Link href={centerPath(center)} target="_blank">
                <ExternalLink className="mr-1.5 size-4" aria-hidden="true" />
                Ma page publique
              </Link>
            </Button>
          )}
        </div>
      </header>

      {banner && banner.tone !== "success" && (
        <StatusBanner
          banner={banner}
          action={
            banner.cta && (
              <Button asChild size="sm" className="shrink-0 rounded-full">
                <Link href="/dashboard/centre/documents">Documents légaux</Link>
              </Button>
            )
          }
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="Présentation"
            description="Le nom et le texte que voient les candidats sur vos formations et votre page."
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">Nom du centre</Label>
              <Input
                id="name"
                autoCapitalize="words"
                value={form.name}
                onChange={setCased("name", capitalizeFirst)}
                required
              />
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
                placeholder="Votre centre, vos spécialités, vos locaux, vos taux de réussite…"
              />
              {form.description.trim().length < 50 && (
                <p className="text-muted-foreground text-xs">
                  Une présentation d&apos;au moins 50 caractères rend votre page visible sur les moteurs de recherche.
                </p>
              )}
            </div>
          </Card>

          <Card title="Coordonnées" description="L'adresse sert aussi à vous situer dans la recherche par département.">
            <AddressField
              value={address}
              onChange={setAddress}
              complement={form.address_complement}
              onComplementChange={(v) => setForm((f) => ({ ...f, address_complement: v }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email de contact</Label>
                <Input id="email" type="email" value={form.email} onChange={set("email")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="phone">Téléphone</Label>
                <PhoneInput id="phone" value={form.phone} onChange={(phone) => setForm((f) => ({ ...f, phone }))} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="website">Site web</Label>
              <Input id="website" type="url" placeholder="https://" value={form.website} onChange={set("website")} />
            </div>
          </Card>

          <Card
            title="Identification"
            description={
              identityLocked
                ? "Vérifiés par notre équipe : pour modifier le SIRET ou le NDA, contactez le support."
                : "Utilisés par notre équipe pour vérifier votre centre."
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="siret" className="flex items-center gap-1.5">
                  SIRET
                  {identityLocked && <Lock className="size-3 text-muted-foreground" aria-label="Verrouillé" />}
                </Label>
                <DigitsInput
                  id="siret"
                  placeholder="123 456 789 00012"
                  value={form.siret}
                  format={formatSiret}
                  maxDigits={14}
                  onChange={(siret) => setForm((f) => ({ ...f, siret }))}
                  disabled={identityLocked}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="nda" className="flex items-center gap-1.5">
                  Déclaration d&apos;activité (NDA)
                  {identityLocked && <Lock className="size-3 text-muted-foreground" aria-label="Verrouillé" />}
                </Label>
                <DigitsInput
                  id="nda"
                  placeholder="11 75 1234567"
                  value={form.nda_number}
                  format={formatNda}
                  maxDigits={11}
                  onChange={(nda_number) => setForm((f) => ({ ...f, nda_number }))}
                  disabled={identityLocked}
                />
              </div>
            </div>
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold tracking-[-0.01em]">Documents légaux</h2>
              <Link
                href="/dashboard/centre/documents"
                className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
              >
                {docsToDo ? "Compléter" : "Voir"}
              </Link>
            </div>
            <DocChecklist documents={documents} hrefFor={(code) => `/dashboard/centre/documents#${code}`} />
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
            <h2 className="font-semibold tracking-[-0.01em]">Compte</h2>
            <dl className="flex flex-col gap-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Offre</dt>
                <dd>
                  <Link href="/dashboard/abonnement-centre" className="font-medium text-primary hover:underline">
                    {CENTER_PLAN_LABELS[plan] ?? "Standard"}
                  </Link>
                </dd>
              </div>
              {center?.created_at && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Membre depuis</dt>
                  <dd className="font-medium">
                    {new Date(center.created_at).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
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
