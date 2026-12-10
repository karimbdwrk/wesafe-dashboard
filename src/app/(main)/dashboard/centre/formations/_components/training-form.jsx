"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Info, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  FormActions,
  FormSection,
  PageHeader,
  PageSkeleton,
  Segmented,
  ToggleChip,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  currentUserId,
  FUNDING_OPTIONS,
  fetchCategories,
  LOCATION_TYPES,
  parseHours,
  parsePriceCents,
  TRAINING_FAMILIES,
  toastError,
  trainerRequirements,
} from "@/lib/training/catalog";
import { fetchMyCenter } from "@/lib/training/center";
import { documentLabel } from "@/lib/training/training";

import { AddressField, addressColumns, addressFromRow } from "../../_components/address-field";

const decimalInput = (n) => (n == null ? "" : String(n).replace(".", ","));

/**
 * Création (trainingId absent, enregistrée en brouillon) ou modification d'une
 * formation. Les sessions se gèrent ensuite sur la fiche de la formation.
 */
export function TrainingForm({ trainingId }) {
  const router = useRouter();
  const isEdit = !!trainingId;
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
                .from("trainings")
                .select("*")
                .eq("id", trainingId)
                .single()
                .then(({ data, error }) => {
                  if (error) throw error;
                  return data;
                })
            : fetchMyCenter().then(({ center }) => center),
        ]);
        setCategories(cats);
        setForm({
          category_code: isEdit ? row.category_code : "",
          title: isEdit ? row.title : "",
          description: (isEdit && row.description) || "",
          prerequisites: (isEdit && row.prerequisites) || "",
          hours: isEdit ? decimalInput(row.duration_hours) : "",
          price: isEdit ? decimalInput(row.price_cents == null ? null : row.price_cents / 100) : "",
          funding: (isEdit && row.funding_options) || [],
          location_type: (isEdit && row.location_type) || "onsite",
        });
        // Nouvelle formation : adresse du centre proposée par défaut
        setAddress(addressFromRow(row));
      } catch (e) {
        console.error("Chargement de la formation :", e);
        toast.error("Impossible de charger la formation.");
        router.replace("/dashboard/centre/formations");
      }
    }
    load();
  }, [isEdit, trainingId, router]);

  if (!form) return <PageSkeleton />;

  const category = categories.find((c) => c.code === form.category_code);
  const requirements = trainerRequirements(category);
  const needsAddress = form.location_type !== "remote";
  const hours = parseHours(form.hours);
  const priceCents = parsePriceCents(form.price);

  let formError = "";
  if (!form.category_code) formError = "Choisissez une catégorie de formation.";
  else if (!form.title.trim()) formError = "Indiquez un intitulé.";
  else if (Number.isNaN(hours)) formError = "Durée invalide (en heures).";
  else if (Number.isNaN(priceCents)) formError = "Prix invalide.";
  else if (needsAddress && !address) formError = "Choisissez une adresse dans la liste.";

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function selectCategory(code) {
    const next = categories.find((c) => c.code === code);
    // Intitulé proposé tant qu'il est vide ou encore celui de la catégorie précédente
    setForm((f) => ({
      ...f,
      category_code: code,
      title: !f.title.trim() || f.title === category?.label ? (next?.label ?? f.title) : f.title,
    }));
  }

  function toggleFunding(code, checked) {
    setForm((f) => ({ ...f, funding: checked ? [...f.funding, code] : f.funding.filter((c) => c !== code) }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (formError) return toast.error(formError);
    setSubmitting(true);
    const payload = {
      category_code: form.category_code,
      title: form.title.trim(),
      description: form.description.trim() || null,
      prerequisites: form.prerequisites.trim() || null,
      duration_hours: hours,
      price_cents: priceCents,
      funding_options: form.funding,
      location_type: form.location_type,
      ...addressColumns(needsAddress ? address : null),
    };
    const query = isEdit
      ? supabase.from("trainings").update(payload).eq("id", trainingId).select("id").single()
      : supabase
          .from("trainings")
          .insert({ ...payload, center_id: await currentUserId() })
          .select("id")
          .single();
    const { data, error } = await query;
    if (error) {
      setSubmitting(false);
      return toastError(error, "L'enregistrement a échoué.");
    }
    toast.success(isEdit ? "Formation mise à jour." : "Brouillon créé", {
      description: isEdit ? undefined : "Ajoutez une session pour pouvoir publier.",
    });
    router.push(`/dashboard/centre/formations/${data.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8">
      <PageHeader
        back={
          isEdit
            ? { href: `/dashboard/centre/formations/${trainingId}`, label: "Retour à la formation" }
            : { href: "/dashboard/centre/formations", label: "Mes formations" }
        }
        title={isEdit ? "Modifier la formation" : "Nouvelle formation"}
        description={
          isEdit
            ? "Les modifications sont visibles tout de suite si la formation est publiée."
            : "Elle est enregistrée en brouillon : vous la publierez après avoir ajouté une session."
        }
      />

      <div className="flex flex-col gap-8">
        <FormSection title="Formation" description="La catégorie détermine les documents exigés des formateurs.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category">Catégorie</Label>
            <Select value={form.category_code} onValueChange={selectCategory}>
              <SelectTrigger id="category" className="w-full">
                <SelectValue placeholder="Choisir une catégorie" />
              </SelectTrigger>
              <SelectContent>
                {TRAINING_FAMILIES.map((family) => {
                  const items = categories.filter((c) => c.family === family.code);
                  if (!items.length) return null;
                  return (
                    <SelectGroup key={family.code}>
                      <SelectLabel>{family.label}</SelectLabel>
                      {items.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          {category && (
            <div className="flex gap-3 rounded-xl bg-muted/60 p-3.5 text-sm">
              <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="font-medium">Documents exigés des formateurs assignés</p>
                <p className="text-muted-foreground">
                  {["Pièce d'identité", ...requirements.map(documentLabel)].join(" · ")}
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Assigner un formateur est facultatif. S&apos;il y en a, chacun doit être vérifié pour cette catégorie
                  pour que la formation soit visible.
                </p>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">Intitulé</Label>
            <Input id="title" value={form.title} onChange={set("title")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={4} value={form.description} onChange={set("description")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="prerequisites">Prérequis</Label>
            <Textarea id="prerequisites" rows={2} value={form.prerequisites} onChange={set("prerequisites")} />
          </div>
        </FormSection>

        <FormSection title="Durée et tarif" description="Le candidat règle directement auprès de votre centre.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hours">Durée (heures)</Label>
              <Input id="hours" inputMode="decimal" placeholder="35" value={form.hours} onChange={set("hours")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="price">Prix indicatif (€)</Label>
              <Input id="price" inputMode="decimal" placeholder="1 250" value={form.price} onChange={set("price")} />
            </div>
          </div>
          <fieldset>
            <legend className="mb-2 font-medium text-sm">Financements acceptés</legend>
            <div className="flex flex-wrap gap-1.5">
              {FUNDING_OPTIONS.map((f) => (
                <ToggleChip
                  key={f.code}
                  pressed={form.funding.includes(f.code)}
                  onToggle={(next) => toggleFunding(f.code, next)}
                >
                  {f.label}
                </ToggleChip>
              ))}
            </div>
          </fieldset>
        </FormSection>

        <FormSection title="Lieu">
          <Segmented
            label="Type de lieu"
            value={form.location_type}
            onChange={(key) => setForm((f) => ({ ...f, location_type: key }))}
            options={LOCATION_TYPES.map((l) => ({ key: l.key, label: l.label }))}
          />
          {needsAddress && <AddressField value={address} onChange={setAddress} />}
        </FormSection>
      </div>

      <FormActions>
        <Button type="button" variant="ghost" className="rounded-full" asChild>
          <Link href={isEdit ? `/dashboard/centre/formations/${trainingId}` : "/dashboard/centre/formations"}>
            Annuler
          </Link>
        </Button>
        <Button type="submit" className="rounded-full" disabled={submitting}>
          {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
          {isEdit ? "Enregistrer" : "Créer le brouillon"}
        </Button>
      </FormActions>
    </form>
  );
}
