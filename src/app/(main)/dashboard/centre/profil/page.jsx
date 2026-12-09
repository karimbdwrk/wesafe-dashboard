"use client";

import { useEffect, useRef, useState } from "react";

import { Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import { fetchMyCenter, formatNda, formatSiret } from "@/lib/training/center";
import { CENTER_STATUS, errorMessage } from "@/lib/training/training";

import { StatusBadge } from "../../formation/_components/training-ui";
import { CenterPageSkeleton } from "../_components/center-ui";

const addressLabel = (a) =>
  a ? [a.street, [a.postcode, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";

/**
 * Adresse avec suggestions (api-adresse.data.gouv.fr), comme le champ de l'app :
 * renseigne aussi le département et les coordonnées (recherche par lieu).
 */
function AddressField({ value, onChange }) {
  const [query, setQuery] = useState(addressLabel(value));
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const timer = useRef(null);

  function search(text) {
    setQuery(text);
    onChange(null); // tant qu'aucune suggestion n'est choisie
    clearTimeout(timer.current);
    if (text.trim().length < 4) return setSuggestions([]);
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(text)}&limit=5`);
        const json = await res.json();
        setSuggestions(
          (json.features ?? []).map((item) => {
            const ctx = (item.properties.context || "").split(", ");
            return {
              label: item.properties.label,
              street: item.properties.name,
              postcode: item.properties.postcode,
              city: item.properties.city,
              department_code: ctx[0] || null,
              latitude: item.geometry?.coordinates?.[1] ?? null,
              longitude: item.geometry?.coordinates?.[0] ?? null,
            };
          }),
        );
        setOpen(true);
      } catch {
        setSuggestions([]);
      }
    }, 300);
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor="address">Adresse</Label>
      <Input
        id="address"
        autoComplete="off"
        value={query}
        onChange={(e) => search(e.target.value)}
        onFocus={() => suggestions.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Numéro, rue, ville"
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-md">
          {suggestions.map((s) => (
            <li key={s.label}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s);
                  setQuery(s.label);
                  setOpen(false);
                }}
              >
                <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Fiche du centre : coordonnées modifiables, SIRET/NDA figés une fois le centre vérifié. */
export default function CenterProfilePage() {
  const [center, setCenter] = useState(null);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchMyCenter().then(({ center }) => {
      setCenter(center);
      setForm({
        name: center?.name ?? "",
        description: center?.description ?? "",
        email: center?.email ?? "",
        phone: center?.phone ?? "",
        website: center?.website ?? "",
        siret: center?.siret ?? "",
        nda_number: center?.nda_number ?? "",
      });
      setAddress(
        center?.street || center?.city
          ? {
              street: center.street,
              postcode: center.postcode,
              city: center.city,
              department_code: center.department_code,
              latitude: center.latitude,
              longitude: center.longitude,
            }
          : null,
      );
    });
  }, []);

  if (!form) return <CenterPageSkeleton />;

  // SIRET et NDA ont servi à la vérification : un centre vérifié passe par le support.
  const identityLocked = center?.status === "verified";
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const digits = (key, max) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.value.replace(/\D/g, "").slice(0, max) }));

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
    toast.success("Fiche du centre enregistrée.");
  }

  return (
    <form onSubmit={handleSave} className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Mon centre</h1>
          <p className="text-muted-foreground text-sm">Ces informations sont visibles par les candidats.</p>
        </div>
        {center?.status && <StatusBadge map={CENTER_STATUS} status={center.status} />}
      </div>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Présentation</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Nom du centre</Label>
          <Input id="name" value={form.name} onChange={set("name")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" rows={4} value={form.description} onChange={set("description")} />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Coordonnées</h2>
        <AddressField value={address} onChange={setAddress} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email de contact</Label>
            <Input id="email" type="email" value={form.email} onChange={set("email")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">Téléphone</Label>
            <Input id="phone" type="tel" value={form.phone} onChange={set("phone")} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="website">Site web</Label>
          <Input id="website" type="url" placeholder="https://" value={form.website} onChange={set("website")} />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Identification</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="siret">SIRET</Label>
            <Input
              id="siret"
              inputMode="numeric"
              value={identityLocked ? formatSiret(form.siret) : form.siret}
              onChange={digits("siret", 14)}
              disabled={identityLocked}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nda">Numéro de déclaration d&apos;activité (NDA)</Label>
            <Input
              id="nda"
              inputMode="numeric"
              value={identityLocked ? formatNda(form.nda_number) : form.nda_number}
              onChange={digits("nda_number", 11)}
              disabled={identityLocked}
            />
          </div>
        </div>
        {identityLocked && (
          <p className="text-muted-foreground text-xs">
            Votre centre est vérifié : pour modifier le SIRET ou le NDA, contactez le support.
          </p>
        )}
      </section>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
