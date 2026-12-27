"use client";

import { useEffect, useId, useState } from "react";

import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AddressField, addressLabel } from "@/app/(main)/dashboard/centre/_components/address-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { currentCandidateId } from "@/lib/candidate/candidate";
import {
  DRIVING_LICENSE_OPTIONS,
  fetchMyEditableProfile,
  GENDER_OPTIONS,
  isPhoneTaken,
  LANGUAGE_OPTIONS,
  parseDrivingLicenses,
  parseLanguages,
  phoneToDb,
  phoneToInput,
  updateMyProfile,
} from "@/lib/candidate/profile";
import { formatPhone } from "@/lib/phone";
import { logActivity } from "@/lib/supabase/activity";
import { formatInput, formatName } from "@/lib/text-case";

import { FormActions, FormSection, PageHeader, PageSkeleton, ToggleChip } from "../../../_components/space-ui";

function Optional() {
  return <span className="font-normal text-muted-foreground">(facultatif)</span>;
}

function SwitchRow({ label, description, checked, onChange }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="font-medium text-[0.9375rem]">
          {label}
        </Label>
        {description && <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-0.5" />
    </div>
  );
}

const addressFromProfile = (p) =>
  p.street || p.city
    ? {
        street: p.street,
        postcode: p.postcode,
        city: p.city,
        department: p.department,
        department_code: p.department_code,
        region: p.region,
        region_code: p.region_code,
        latitude: p.latitude,
        longitude: p.longitude,
      }
    : null;

function formFromProfile(p) {
  return {
    firstname: p.firstname ?? "",
    lastname: p.lastname ?? "",
    gender: p.gender ?? "",
    birthday: p.birthday ? String(p.birthday).slice(0, 10) : "",
    phone: formatPhone(phoneToInput(p.phone)),
    is_beginner: !!p.is_beginner,
    former_soldier: !!p.former_soldier,
    driving_licenses: parseDrivingLicenses(p.driving_licenses),
    languages: parseLanguages(p.languages),
    height: p.height != null ? String(p.height) : "",
    weight: p.weight != null ? String(p.weight) : "",
  };
}

/** Modification du profil candidat : miroir de wesafe-app/app/updateprofile.jsx (mêmes champs, mêmes formats). */
export default function EditCandidateProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [addressQuery, setAddressQuery] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const id = await currentCandidateId();
        const p = await fetchMyEditableProfile(id);
        setProfile(p);
        setForm(formFromProfile(p));
        setAddress(addressFromProfile(p));
        setAddressQuery(addressLabel(addressFromProfile(p)));
      } catch (e) {
        console.error("[candidat] profil :", e);
        toast.error("Impossible de charger votre profil.");
      }
    })();
  }, []);

  if (!form) return <PageSkeleton />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Majuscules automatiques pendant la saisie (src/lib/text-case.js), curseur conservé
  const setCased = (key, transform) => (e) => formatInput(e, transform, (v) => setForm((f) => ({ ...f, [key]: v })));
  const toggleIn = (key, value) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));

  const savedAddress = addressFromProfile(profile);
  const dirty =
    JSON.stringify(form) !== JSON.stringify(formFromProfile(profile)) ||
    addressLabel(address) !== addressLabel(savedAddress) ||
    (!address && addressQuery.trim() !== "" && !savedAddress);

  const phoneDigits = form.phone.replace(/\D/g, "");
  const phoneChanged = phoneDigits !== phoneToInput(profile.phone);
  const today = new Date().toISOString().slice(0, 10);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.firstname.trim() || !form.lastname.trim()) return toast.error("Renseignez votre prénom et votre nom.");
    if (phoneDigits && phoneChanged && !/^0[67]\d{8}$/.test(phoneDigits)) {
      return toast.error("Saisissez un numéro de mobile (06 ou 07).");
    }
    if (!address && addressQuery.trim()) return toast.error("Choisissez votre adresse dans la liste.");
    if (form.birthday && form.birthday > today) return toast.error("La date de naissance est dans le futur.");
    for (const [key, label, min, max] of [
      ["height", "La taille", 100, 250],
      ["weight", "Le poids", 30, 250],
    ]) {
      const n = Number(form[key].replace(",", "."));
      if (form[key] && (Number.isNaN(n) || n < min || n > max)) {
        return toast.error(`${label} doit être entre ${min} et ${max}.`);
      }
    }

    setSaving(true);
    try {
      if (phoneDigits && phoneChanged && (await isPhoneTaken(profile.id, phoneDigits))) {
        setSaving(false);
        return toast.error("Ce numéro est déjà utilisé par un autre compte.");
      }
      const payload = {
        firstname: formatName(form.firstname).trim(),
        lastname: formatName(form.lastname).trim(),
        gender: form.gender || null,
        birthday: form.birthday || null,
        street: address?.street ?? null,
        postcode: address?.postcode ?? null,
        city: address?.city ?? null,
        department: address?.department ?? null,
        department_code: address?.department_code ?? null,
        region: address?.region ?? null,
        region_code: address?.region_code ?? null,
        latitude: address?.latitude ?? null,
        longitude: address?.longitude ?? null,
        former_soldier: form.former_soldier,
        is_beginner: form.is_beginner,
        driving_licenses: form.driving_licenses.length ? JSON.stringify(form.driving_licenses) : null,
        languages: form.languages.length ? JSON.stringify(form.languages) : null,
        height: form.height ? Number(form.height.replace(",", ".")) : null,
        weight: form.weight ? Number(form.weight.replace(",", ".")) : null,
        // Un numéro inchangé garde son statut ; un nouveau numéro repart en attente (comme l'app)
        phone: phoneDigits ? (phoneChanged ? phoneToDb(phoneDigits) : profile.phone) : null,
        phone_status: phoneDigits ? (phoneChanged ? "pending" : profile.phone_status) : null,
      };
      // Adresse inchangée : colonnes enregistrées gardées telles quelles (département, région…)
      if (address && addressLabel(address) === addressLabel(savedAddress)) {
        for (const key of Object.keys(savedAddress)) payload[key] = profile[key];
      }
      await updateMyProfile(profile.id, payload);
      logActivity(profile.id, "update_profile");
      toast.success("Profil mis à jour.");
      router.push("/dashboard/candidat/profil");
    } catch (err) {
      console.error("[candidat] enregistrement du profil :", err);
      toast.error("Impossible d'enregistrer le profil.", { description: err?.message });
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8" noValidate>
      <PageHeader
        back={{ href: "/dashboard/candidat/profil", label: "Mon profil" }}
        title="Modifier mon profil"
        description="Les mêmes informations que dans l'app WeSafe : une modification ici s'y retrouve."
      />

      <div className="flex flex-col gap-8">
        <FormSection title="Identité">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="firstname">Prénom</Label>
              <Input
                id="firstname"
                autoComplete="given-name"
                autoCapitalize="words"
                value={form.firstname}
                onChange={setCased("firstname", formatName)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lastname">Nom</Label>
              <Input
                id="lastname"
                autoComplete="family-name"
                autoCapitalize="words"
                value={form.lastname}
                onChange={setCased("lastname", formatName)}
                required
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gender">Genre</Label>
              <Select value={form.gender} onValueChange={(v) => setForm((f) => ({ ...f, gender: v }))}>
                <SelectTrigger id="gender" className="w-full">
                  <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent>
                  {GENDER_OPTIONS.map((g) => (
                    <SelectItem key={g.value} value={g.value}>
                      {g.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="birthday">Date de naissance</Label>
              <Input
                id="birthday"
                type="date"
                autoComplete="bday"
                max={today}
                value={form.birthday}
                onChange={set("birthday")}
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Téléphone" description="Visible par les recruteurs qui ont retenu votre candidature.">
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
        </FormSection>

        <FormSection
          title="Adresse"
          description="Sert à vous proposer les offres et les formations proches de chez vous."
        >
          <AddressField value={address} onChange={setAddress} onQueryChange={setAddressQuery} />
        </FormSection>

        <FormSection
          title="Expérience"
          description="Pas encore de carte professionnelle ni de diplôme de sécurité ? Indiquez que vous débutez : vous pourrez réserver une formation pour démarrer, puis postuler une fois votre carte pro ajoutée."
        >
          <SwitchRow
            label="Je débute"
            checked={form.is_beginner}
            onChange={(v) => setForm((f) => ({ ...f, is_beginner: v }))}
          />
        </FormSection>

        <FormSection title="Profil">
          <SwitchRow
            label="Ancien militaire"
            checked={form.former_soldier}
            onChange={(v) => setForm((f) => ({ ...f, former_soldier: v }))}
          />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-medium text-sm">
              Permis de conduire <Optional />
            </legend>
            <div className="flex flex-wrap gap-2">
              {DRIVING_LICENSE_OPTIONS.map((dl) => (
                <ToggleChip
                  key={dl.value}
                  pressed={form.driving_licenses.includes(dl.value)}
                  onToggle={() => toggleIn("driving_licenses", dl.value)}
                >
                  <span title={dl.title}>
                    {dl.label} <span className="text-muted-foreground">· {dl.title.replace("Permis ", "")}</span>
                  </span>
                </ToggleChip>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-medium text-sm">
              Langues parlées <Optional />
            </legend>
            <div className="flex flex-wrap gap-2">
              {LANGUAGE_OPTIONS.map((l) => (
                <ToggleChip
                  key={l.value}
                  pressed={form.languages.includes(l.value)}
                  onToggle={() => toggleIn("languages", l.value)}
                >
                  {l.label}
                </ToggleChip>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:max-w-sm sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="height">
                Taille (cm) <Optional />
              </Label>
              <Input
                id="height"
                inputMode="numeric"
                placeholder="175"
                value={form.height}
                onChange={(e) => setForm((f) => ({ ...f, height: e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="weight">
                Poids (kg) <Optional />
              </Label>
              <Input
                id="weight"
                inputMode="numeric"
                placeholder="70"
                value={form.weight}
                onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) }))}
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
