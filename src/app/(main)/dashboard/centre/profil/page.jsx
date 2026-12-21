"use client";

import { useEffect, useState } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { LogoUploader } from "@/app/(main)/dashboard/_components/logo-uploader";
import {
  FormActions,
  FormSection,
  PageHeader,
  PageSkeleton,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatPhone } from "@/lib/phone";
import { supabase } from "@/lib/supabase/supabaseClient";
import { fetchMyCenter, formatNda, formatSiret } from "@/lib/training/center";
import { CENTER_STATUS, errorMessage } from "@/lib/training/training";

import { AddressField } from "../_components/address-field";

/** Fiche du centre : coordonnées modifiables, SIRET/NDA figés une fois le centre vérifié. */
export default function CenterProfilePage() {
  const [center, setCenter] = useState(null);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    fetchMyCenter().then(({ center }) => {
      setCenter(center);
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
  const digits = (key, max) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.value.replace(/\D/g, "").slice(0, max) }));

  const dirty = JSON.stringify([form, address]) !== saved;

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
      name: form.name.trim(),
      description: form.description.trim() || null,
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
    <form onSubmit={handleSave} className="flex flex-col gap-8">
      <PageHeader
        title="Mon centre"
        description="Ces informations apparaissent sur votre page publique et sur vos formations."
        meta={center?.status && <StatusPill map={CENTER_STATUS} status={center.status} />}
      />

      <div className="flex flex-col gap-8">
        <FormSection title="Logo" description="Affiché sur vos formations et sur la page publique de votre centre.">
          <div className="flex items-center gap-5">
            <LogoUploader
              table="training_centers"
              owner={center}
              title="Logo du centre"
              note="Utilisez une image nette, de préférence sur fond blanc. Le logo apparaît sur vos formations et sur la page publique de votre centre."
              onUploaded={(url) => setCenter((c) => ({ ...c, logo_url: url }))}
            />
            <p className="max-w-xs text-muted-foreground text-sm leading-relaxed">
              Image nette, de préférence sur fond blanc. Cliquez sur le logo pour le changer.
            </p>
          </div>
        </FormSection>

        <FormSection title="Présentation" description="Le nom et le texte que voient les candidats.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nom du centre</Label>
            <Input id="name" value={form.name} onChange={set("name")} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={5} value={form.description} onChange={set("description")} />
          </div>
        </FormSection>

        <FormSection
          title="Coordonnées"
          description="L'adresse sert aussi à vous situer dans la recherche par département."
        >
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
        </FormSection>

        <FormSection
          title="Identification"
          description={
            identityLocked
              ? "Votre centre est vérifié : pour modifier le SIRET ou le NDA, contactez le support."
              : "Utilisés par notre équipe pour vérifier votre centre."
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="siret">SIRET</Label>
              <Input
                id="siret"
                inputMode="numeric"
                className="tabular-nums"
                value={identityLocked ? formatSiret(form.siret) : form.siret}
                onChange={digits("siret", 14)}
                disabled={identityLocked}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nda">Déclaration d&apos;activité (NDA)</Label>
              <Input
                id="nda"
                inputMode="numeric"
                className="tabular-nums"
                value={identityLocked ? formatNda(form.nda_number) : form.nda_number}
                onChange={digits("nda_number", 11)}
                disabled={identityLocked}
              />
            </div>
          </div>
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
