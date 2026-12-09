"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  currentUserId,
  fetchCategories,
  LOCATION_TYPES,
  TRAINER_CONTRACT_TYPES,
  TRAINING_FAMILIES,
  toastError,
  tomorrowISO,
} from "@/lib/training/catalog";
import { fetchMyCenter } from "@/lib/training/center";

import { AddressField, addressColumns, addressFromRow } from "../../_components/address-field";
import { CenterPageSkeleton } from "../../_components/center-ui";

/** Création (enregistrée en brouillon) ou modification d'une offre « Formateur … ». */
export function OfferForm({ offerId }) {
  const router = useRouter();
  const isEdit = !!offerId;
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [cats, row] = await Promise.all([
          fetchCategories(),
          isEdit
            ? supabase
                .from("trainer_job_offers")
                .select("*")
                .eq("id", offerId)
                .single()
                .then(({ data, error }) => {
                  if (error) throw error;
                  return data;
                })
            : fetchMyCenter().then(({ center }) => center),
        ]);
        setCategories(cats);
        setForm({
          title: isEdit ? row.title : "",
          category_codes: (isEdit && row.category_codes) || [],
          contract_type: (isEdit && row.contract_type) || "freelance",
          pay: (isEdit && row.pay) || "",
          start_date: (isEdit && row.start_date) || "",
          description: (isEdit && row.description) || "",
          requirements: (isEdit && row.requirements) || "",
          location_type: (isEdit && row.location_type) || "onsite",
        });
        setAddress(addressFromRow(row));
      } catch (e) {
        console.error("Chargement de l'offre :", e);
        toast.error("Impossible de charger l'offre.");
        router.replace("/dashboard/centre/recrutement");
      }
    }
    load();
  }, [isEdit, offerId, router]);

  if (!form) return <CenterPageSkeleton />;

  const needsAddress = form.location_type !== "remote";
  const labelOf = (code) => categories.find((c) => c.code === code)?.label ?? code;

  let formError = "";
  if (!form.category_codes.length) formError = "Choisissez au moins une spécialité.";
  else if (!form.title.trim()) formError = "Indiquez un intitulé.";
  else if (needsAddress && !address) formError = "Choisissez une adresse dans la liste.";

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function toggleCode(code, checked) {
    setForm((f) => {
      const next = checked ? [...f.category_codes, code] : f.category_codes.filter((c) => c !== code);
      // Intitulé proposé tant qu'il est vide
      const title = !f.title.trim() && next.length === 1 ? `Formateur ${labelOf(next[0])}` : f.title;
      return { ...f, category_codes: next, title };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (formError) return toast.error(formError);
    setSubmitting(true);
    const payload = {
      title: form.title.trim(),
      category_codes: form.category_codes,
      contract_type: form.contract_type,
      pay: form.pay.trim() || null,
      start_date: form.start_date || null,
      description: form.description.trim() || null,
      requirements: form.requirements.trim() || null,
      location_type: form.location_type,
      ...addressColumns(needsAddress ? address : null),
    };
    const { data, error } = isEdit
      ? await supabase.from("trainer_job_offers").update(payload).eq("id", offerId).select("id").single()
      : await supabase
          .from("trainer_job_offers")
          .insert({ ...payload, center_id: await currentUserId() })
          .select("id")
          .single();
    if (error) {
      setSubmitting(false);
      return toastError(error, "L'enregistrement a échoué.");
    }
    toast.success(isEdit ? "Offre mise à jour." : "Brouillon créé.");
    router.push(`/dashboard/centre/recrutement/${data.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-bold text-2xl tracking-tight">
          {isEdit ? "Modifier l'offre" : "Nouvelle offre de formateur"}
        </h1>
        <p className="text-muted-foreground text-sm">
          Le candidat retenu rejoint automatiquement vos formateurs. Il fera ensuite vérifier ses spécialités.
        </p>
      </div>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Spécialités recherchées</h2>
        <div className="max-h-72 overflow-y-auto rounded-lg border p-3">
          {TRAINING_FAMILIES.map((family) => {
            const items = categories.filter((c) => c.family === family.code);
            if (!items.length) return null;
            return (
              <fieldset key={family.code} className="mb-3 flex flex-col gap-1.5 last:mb-0">
                <legend className="mb-1 font-medium text-muted-foreground text-xs uppercase tracking-wide">
                  {family.label}
                </legend>
                {items.map((c) => (
                  <Label key={c.code} className="flex items-center gap-2 font-normal">
                    <Checkbox
                      checked={form.category_codes.includes(c.code)}
                      onCheckedChange={(checked) => toggleCode(c.code, checked === true)}
                    />
                    {c.label}
                  </Label>
                ))}
              </fieldset>
            );
          })}
        </div>
        {form.category_codes.length > 0 && (
          <p className="text-muted-foreground text-sm">{form.category_codes.map(labelOf).join(", ")}</p>
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Poste</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="title">Intitulé</Label>
          <Input id="title" value={form.title} onChange={set("title")} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contract">Contrat</Label>
            <Select value={form.contract_type} onValueChange={(v) => setForm((f) => ({ ...f, contract_type: v }))}>
              <SelectTrigger id="contract" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRAINER_CONTRACT_TYPES.map((c) => (
                  <SelectItem key={c.key} value={c.key}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pay">Rémunération</Label>
            <Input id="pay" placeholder="250 € / jour" value={form.pay} onChange={set("pay")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="start">Début (facultatif)</Label>
            <Input id="start" type="date" min={tomorrowISO()} value={form.start_date} onChange={set("start_date")} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" rows={4} value={form.description} onChange={set("description")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="requirements">Profil recherché</Label>
          <Textarea id="requirements" rows={3} value={form.requirements} onChange={set("requirements")} />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Lieu</h2>
        <div className="flex flex-wrap gap-2">
          {LOCATION_TYPES.map((l) => (
            <Button
              key={l.key}
              type="button"
              size="sm"
              variant={form.location_type === l.key ? "default" : "outline"}
              aria-pressed={form.location_type === l.key}
              onClick={() => setForm((f) => ({ ...f, location_type: l.key }))}
            >
              {l.label}
            </Button>
          ))}
        </div>
        {needsAddress && <AddressField value={address} onChange={setAddress} />}
      </section>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" asChild>
          <Link href={isEdit ? `/dashboard/centre/recrutement/${offerId}` : "/dashboard/centre/recrutement"}>
            Annuler
          </Link>
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
          {isEdit ? "Enregistrer" : "Créer le brouillon"}
        </Button>
      </div>
    </form>
  );
}
