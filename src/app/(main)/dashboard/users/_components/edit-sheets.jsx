"use client";

import { useState } from "react";

import { Building2, Check, MapPin, Plus, X } from "lucide-react";

import { Segmented, ToggleChip } from "@/app/(main)/dashboard/_components/space-ui";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

import { reviewInputClass } from "./review-dialog";

/*
 * Panneaux de modification (candidat, entreprise) ouverts depuis le détail de
 * la page Utilisateurs. Même anatomie que les modales de vérification :
 * en-tête fixe, sections groupées qui défilent, pied Annuler / Enregistrer.
 */

const LICENSES = ["AM", "A1", "A2", "A", "B", "BE", "B1", "C1", "C1E", "C", "CE", "D1", "D1E", "D", "DE"];

/** Liste « a, b, c » stockée en base ↔ tableau. */
const splitList = (s) =>
  (s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

// ─── Briques ─────────────────────────────────────────────────────────────────

function EditSheetShell({ open, onOpenChange, leading, title, subtitle, children, onSave, canSave, saveLabel }) {
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    if (busy || !canSave) return;
    setBusy(true);
    try {
      await onSave();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-md">
        <form onSubmit={save} noValidate className="flex h-full min-h-0 flex-col">
          <header className="flex items-center gap-3 border-border/60 border-b px-6 py-4">
            {leading}
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-semibold text-[17px] tracking-tight">{title}</SheetTitle>
              <SheetDescription className="truncate text-sm">{subtitle || " "}</SheetDescription>
            </div>
            <SheetClose
              type="button"
              aria-label="Fermer"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60"
            >
              <X className="size-4" aria-hidden="true" />
            </SheetClose>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto px-6 py-6">{children}</div>

          <footer className="flex items-center justify-end gap-2 border-border/60 border-t bg-muted/30 px-6 py-3.5">
            <SheetClose
              type="button"
              className="h-9 rounded-full px-4 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60"
            >
              Annuler
            </SheetClose>
            <button
              type="submit"
              disabled={busy || !canSave}
              className="h-9 min-w-32 rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm shadow-xs outline-none transition-[opacity,transform] focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
            >
              {busy ? "Enregistrement…" : saveLabel}
            </button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function Group({ title, children, footer }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-1 font-medium text-muted-foreground text-xs uppercase tracking-wide">{title}</h3>
      <div className="flex flex-col gap-4 rounded-2xl bg-muted/50 p-4">{children}</div>
      {footer && <p className="px-1 text-muted-foreground text-xs">{footer}</p>}
    </section>
  );
}

function Field({ label, htmlFor, children, className }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="px-1 font-medium text-sm">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Champ numérique avec unité (cm, kg). */
function UnitInput({ id, name, value, onChange, unit }) {
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        inputMode="numeric"
        value={value}
        onChange={onChange}
        className={cn(reviewInputClass, "pr-10 tabular-nums")}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground text-sm">
        {unit}
      </span>
    </div>
  );
}

function Initials({ name, url }) {
  const [failed, setFailed] = useState(false);
  const initials =
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";
  if (url && !failed) {
    // biome-ignore lint/performance/noImgElement: avatar Supabase
    return <img src={url} alt="" onError={() => setFailed(true)} className="size-11 rounded-full object-cover" />;
  }
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary text-sm">
      {initials}
    </span>
  );
}

// ─── Candidat ────────────────────────────────────────────────────────────────

const sameCommune = (a, profile) => !a || (a.nom === profile?.city && a.codeDepartement === profile?.department_code);

/**
 * `formData` / `setFormData` et la commune choisie restent dans DataTable,
 * qui construit la mise à jour (champs modifiés uniquement).
 */
export function ProfileEditSheet({
  open,
  onOpenChange,
  profile,
  formData,
  setFormData,
  communeResults,
  setCommuneResults,
  selectedCommune,
  setSelectedCommune,
  onSave,
}) {
  const [newLanguage, setNewLanguage] = useState("");
  if (!profile) return null;

  const name = [profile.firstname, profile.lastname].filter(Boolean).join(" ") || profile.email || "Candidat";
  const set = (patch) => setFormData((prev) => ({ ...prev, ...patch }));
  const onInput = (e) => set({ [e.target.name]: e.target.value });

  const licenses = splitList(formData.driving_licenses);
  const languages = splitList(formData.languages);

  const dirty =
    !sameCommune(selectedCommune, profile) ||
    Object.keys(formData).some((k) => k !== "newLanguage" && k !== "newLicense" && formData[k] !== profile[k]);

  async function onPostcode(e) {
    onInput(e);
    const code = e.target.value;
    if (!/^\d{5}$/.test(code)) {
      setCommuneResults([]);
      return;
    }
    try {
      const res = await fetch(
        `https://geo.api.gouv.fr/communes?codePostal=${code}&fields=nom,code,codeDepartement,codeRegion,region,departement,centre`,
      );
      const data = await res.json();
      setCommuneResults(data);
      // Une seule commune : choisie d'office
      setSelectedCommune(data.length === 1 ? data[0] : null);
    } catch {
      setCommuneResults([]);
    }
  }

  function addLanguage() {
    const lang = newLanguage.trim();
    if (!lang) return;
    if (!languages.some((l) => l.toLowerCase() === lang.toLowerCase())) {
      set({ languages: [...languages, lang].join(", ") });
    }
    setNewLanguage("");
  }

  const communes = communeResults.length > 0 ? communeResults : selectedCommune ? [selectedCommune] : [];

  return (
    <EditSheetShell
      open={open}
      onOpenChange={onOpenChange}
      leading={<Initials name={name} url={profile.avatar_url} />}
      title={name}
      subtitle="Modifier le profil candidat"
      onSave={onSave}
      canSave={dirty}
      saveLabel="Enregistrer"
    >
      <Group title="Identité">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prénom" htmlFor="edit-firstname">
            <input
              id="edit-firstname"
              name="firstname"
              autoComplete="off"
              value={formData.firstname || ""}
              onChange={onInput}
              className={reviewInputClass}
            />
          </Field>
          <Field label="Nom" htmlFor="edit-lastname">
            <input
              id="edit-lastname"
              name="lastname"
              autoComplete="off"
              value={formData.lastname || ""}
              onChange={onInput}
              className={reviewInputClass}
            />
          </Field>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="px-1 font-medium text-sm">Genre</span>
          <Segmented
            label="Genre"
            value={formData.gender === "male" || formData.gender === "female" ? formData.gender : null}
            onChange={(gender) => set({ gender })}
            options={[
              { key: "male", label: "Homme" },
              { key: "female", label: "Femme" },
            ]}
          />
        </div>
      </Group>

      <Group title="Coordonnées">
        <Field label="Email" htmlFor="edit-email">
          <input
            id="edit-email"
            name="email"
            type="email"
            autoComplete="off"
            value={formData.email || ""}
            onChange={onInput}
            className={reviewInputClass}
          />
        </Field>
        <Field label="Code postal" htmlFor="edit-postcode">
          <input
            id="edit-postcode"
            name="postcode"
            inputMode="numeric"
            maxLength={5}
            autoComplete="off"
            value={formData.postcode || ""}
            onChange={onPostcode}
            className={cn(reviewInputClass, "tabular-nums")}
          />
        </Field>
        {communes.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="px-1 font-medium text-sm">Commune</span>
            <div
              role="radiogroup"
              aria-label="Commune"
              className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-background"
            >
              {communes.map((c) => {
                const selected = selectedCommune?.nom === c.nom && selectedCommune?.code === c.code;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: ligne de liste sélectionnable
                  <button
                    key={c.code || c.nom}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSelectedCommune(c)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted"
                  >
                    <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-sm">{c.nom}</span>
                      <span className="block truncate text-muted-foreground text-xs">
                        {[c.departement?.nom, c.codeDepartement && `(${c.codeDepartement})`, c.region?.nom]
                          .filter(Boolean)
                          .join(" ")}
                      </span>
                    </span>
                    {selected && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Group>

      <Group title="Parcours">
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="font-medium text-sm">Ancien militaire</span>
          <Switch
            checked={Boolean(formData.former_soldier)}
            onCheckedChange={(checked) => set({ former_soldier: checked })}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Taille" htmlFor="edit-height">
            <UnitInput id="edit-height" name="height" value={formData.height || ""} onChange={onInput} unit="cm" />
          </Field>
          <Field label="Poids" htmlFor="edit-weight">
            <UnitInput id="edit-weight" name="weight" value={formData.weight || ""} onChange={onInput} unit="kg" />
          </Field>
        </div>
      </Group>

      <Group title="Permis de conduire">
        <div className="flex flex-wrap gap-1.5">
          {LICENSES.map((l) => (
            <ToggleChip
              key={l}
              pressed={licenses.includes(l)}
              onToggle={(on) =>
                set({
                  driving_licenses: (on ? [...licenses, l] : licenses.filter((x) => x !== l)).join(", "),
                })
              }
            >
              {l}
            </ToggleChip>
          ))}
        </div>
      </Group>

      <Group title="Langues">
        {languages.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {languages.map((lang) => (
              <span
                key={lang}
                className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background py-1 pr-1 pl-3 text-sm"
              >
                {lang}
                <button
                  type="button"
                  onClick={() => set({ languages: languages.filter((l) => l !== lang).join(", ") })}
                  aria-label={`Retirer ${lang}`}
                  className="flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            aria-label="Ajouter une langue"
            placeholder="Ajouter une langue"
            value={newLanguage}
            onChange={(e) => setNewLanguage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addLanguage();
              }
            }}
            className={reviewInputClass}
          />
          <button
            type="button"
            onClick={addLanguage}
            disabled={!newLanguage.trim()}
            aria-label="Ajouter"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60 disabled:opacity-40"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
      </Group>
    </EditSheetShell>
  );
}

// ─── Entreprise ──────────────────────────────────────────────────────────────

export function CompanyEditSheet({ open, onOpenChange, company, formData, setFormData, onSave }) {
  if (!company) return null;
  const onInput = (e) => setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  const dirty = ["name", "email", "description"].some((k) => (formData[k] ?? "") !== (company[k] ?? ""));

  return (
    <EditSheetShell
      open={open}
      onOpenChange={onOpenChange}
      leading={
        company.logo_url ? (
          // biome-ignore lint/performance/noImgElement: logo Supabase
          <img src={company.logo_url} alt="" className="size-11 rounded-xl border border-border/60 object-cover" />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Building2 className="size-5" aria-hidden="true" />
          </span>
        )
      }
      title={company.name || "Entreprise"}
      subtitle="Modifier l'entreprise"
      onSave={onSave}
      canSave={dirty}
      saveLabel="Enregistrer"
    >
      <Group title="Entreprise">
        <Field label="Nom" htmlFor="edit-company-name">
          <input
            id="edit-company-name"
            name="name"
            autoComplete="off"
            value={formData.name ?? ""}
            onChange={onInput}
            className={reviewInputClass}
          />
        </Field>
        <Field label="Email" htmlFor="edit-company-email">
          <input
            id="edit-company-email"
            name="email"
            type="email"
            autoComplete="off"
            value={formData.email ?? ""}
            onChange={onInput}
            className={reviewInputClass}
          />
        </Field>
        <Field label="Présentation" htmlFor="edit-company-description">
          <textarea
            id="edit-company-description"
            name="description"
            rows={6}
            value={formData.description ?? ""}
            onChange={onInput}
            className={cn(reviewInputClass, "h-auto resize-y py-2.5 leading-relaxed")}
          />
        </Field>
      </Group>

      <Group title="Facturation" footer="Géré par Stripe, non modifiable ici.">
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="text-muted-foreground">Client Stripe</span>
          <span className="truncate font-mono text-xs">{formData.stripe_customer_id || "Aucun"}</span>
        </div>
      </Group>
    </EditSheetShell>
  );
}
