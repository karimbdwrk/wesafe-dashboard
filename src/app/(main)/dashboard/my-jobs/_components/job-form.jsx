"use client";

import { useEffect, useRef, useState } from "react";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY } from "@/constants/categories";
import { CERTIFICATIONS } from "@/constants/certifications";
import { CNAPS_CARDS } from "@/constants/cnapscards";
import { departements } from "@/constants/departements";
import { DIPLOMAS } from "@/constants/diplomas";
import { DRIVING_LICENSES } from "@/constants/drivinglicences";
import { languages as LANGUAGES } from "@/constants/languages";
import { regions } from "@/constants/regions";
import { ht, ttcOf } from "@/lib/billing/format";
import { LAST_MINUTE, SPONSORSHIP } from "@/lib/billing/plans";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { capitalizeFirst, capitalizeSentences, formatInput } from "@/lib/text-case";
import { cn } from "@/lib/utils";

/*
 * Formulaire d'offre d'emploi (création et modification), en grande modale :
 * 5 étapes comme dans l'app (wesafe-app/app/postjob.jsx), puis un récapitulatif.
 * Ordinateur : liste des étapes à gauche ; mobile : plein écran, barre de progression.
 * Les règles (crédit Last Minute débité en base, quota de la formule, sponsoring payé
 * sur la page de paiement) sont inchangées.
 */

// ─── Étapes ───────────────────────────────────────────────────────────────────

const STEPS = [
  { id: 1, title: "Le poste", hint: "Intitulé, catégorie et mise en avant" },
  { id: 2, title: "Lieu et dates", hint: "Où et quand se déroule la mission" },
  { id: 3, title: "Horaires et salaire", hint: "Temps de travail, horaires et rémunération" },
  { id: 4, title: "Description et profil", hint: "Présentez la mission et les qualifications attendues" },
  { id: 5, title: "Exigences et avantages", hint: "Facultatif : permis, langues, frais et avantages" },
  { id: 6, title: "Récapitulatif", hint: "Relisez votre offre avant de la publier" },
];
const FORM_STEPS = STEPS.length - 1;
const RECAP_STEP = STEPS.length;

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };

// ─── Aides ────────────────────────────────────────────────────────────────────

function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "boolean") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function cleanArray(arr) {
  if (!arr || arr.length === 0) return null;
  return JSON.stringify(arr);
}

function getRegionFromDeptCode(code) {
  const dept = departements.find((d) => d.code === code);
  if (!dept) return { region: "", region_code: "" };
  const region = regions.find((r) => r.code === dept.codeRegion);
  return { region: region?.nom ?? "", region_code: dept.codeRegion };
}

const isVacationsOf = (form) => form.contract_type === "cdd" && form.date_mode === "vacations";

/** Erreurs d'une étape (règles inchangées), sans toucher à l'affichage. */
function stepErrors(step, form) {
  const errs = {};
  if (step === 1) {
    if (!form.title.trim() || form.title.trim().length < 3) errs.title = "Intitulé requis (3 caractères minimum)";
    if (!form.category) errs.category = "Choisissez une catégorie";
  }
  if (step === 2) {
    const isVac = isVacationsOf(form);
    if (!form.city.trim()) errs.city = "Choisissez la ville de la mission";
    if (!isVac && !form.start_date && !form.start_date_asap) errs.start_date = "Date de début requise";
    if (form.contract_type === "cdd" && form.date_mode === "dates" && !form.end_date)
      errs.end_date = "Date de fin requise pour un CDD";
    if (form.contract_type === "cdd" && form.date_mode === "dates" && form.end_date && form.start_date > form.end_date)
      errs.end_date = "La date de fin est avant la date de début";
    if (isVac && form.vacations.length === 0) errs.vacations = "Ajoutez au moins une vacation";
  }
  if (step === 3) {
    if (form.salary_type === "hourly" && !form.salary_hourly) errs.salary_hourly = "Taux horaire requis";
    if (form.salary_type === "monthly_fixed" && !form.salary_monthly_fixed)
      errs.salary_monthly_fixed = "Salaire mensuel requis";
    if (form.salary_type === "annual_fixed" && !form.salary_annual_fixed)
      errs.salary_annual_fixed = "Salaire annuel requis";
    if (form.salary_type === "monthly_range" && (!form.salary_monthly_min || !form.salary_monthly_max))
      errs.salary_range = "Fourchette minimum et maximum requises";
    if (form.salary_type === "annual_range" && (!form.salary_annual_min || !form.salary_annual_max))
      errs.salary_range = "Fourchette minimum et maximum requises";
  }
  return errs;
}

const groupBy = (entries, key) =>
  entries.reduce((acc, item) => {
    if (!acc[item[key]]) acc[item[key]] = [];
    acc[item[key]].push(item);
    return acc;
  }, {});

const CATEGORY_GROUP_LABELS = {
  surveillance_humaine: "Surveillance humaine",
  securite_incendie: "Sécurité incendie",
  cynophile: "Cynophile",
  protection_rapprochee: "Protection rapprochée",
  transport_fonds: "Transport de fonds",
  videosurveillance: "Vidéosurveillance",
  surete_aeroportuaire: "Sûreté aéroportuaire",
  encadrement: "Encadrement",
  specialisation: "Spécialisations",
};
const DIPLOMA_GROUP_LABELS = {
  surveillance_humaine: "Surveillance humaine",
  cynophile: "Cynophile",
  protection_rapprochee: "Protection rapprochée",
  videoprotection: "Vidéoprotection",
  securite_incendie: "Sécurité incendie",
};
const CERTIF_GROUP_LABELS = {
  secourisme: "Secourisme",
  habilitation: "Habilitation",
  evenementiel: "Événementiel",
  protection_rapprochee: "Protection rapprochée",
  surete_aeroportuaire: "Sûreté aéroportuaire",
  securite_incendie: "Sécurité incendie",
  cynophile: "Cynophile",
};
const DL_GROUP_LABELS = {
  moto: "Moto",
  vehicule_leger: "Véhicule léger",
  poids_lourd: "Poids lourd",
  transport_personnes: "Transport de personnes",
};

const GROUPED_CATEGORIES = groupBy(CATEGORY, "category");
const DIPLOMA_GROUPS = Object.entries(
  groupBy(
    Object.values(DIPLOMAS).map((d) => ({ ...d })),
    "category",
  ),
).map(([key, items]) => ({
  label: DIPLOMA_GROUP_LABELS[key] ?? key,
  items: items.map((d) => ({ value: d.acronym, name: d.name })),
}));
const CERTIF_GROUPS = Object.entries(
  groupBy(
    Object.values(CERTIFICATIONS).map((c) => ({ ...c })),
    "category",
  ),
).map(([key, items]) => ({
  label: CERTIF_GROUP_LABELS[key] ?? key,
  items: items.map((c) => ({ value: c.acronym, name: c.name })),
}));
const DL_GROUPS = Object.entries(
  groupBy(
    Object.values(DRIVING_LICENSES).map((d) => ({ ...d })),
    "category",
  ),
).map(([key, items]) => ({
  label: DL_GROUP_LABELS[key] ?? key,
  items: items.map((dl) => ({ value: dl.acronym, name: dl.name })),
}));
const CNAPS_OPTIONS = Object.values(CNAPS_CARDS).map((card) => ({ value: card.acronym, name: card.name }));
const LANGUAGE_OPTIONS = LANGUAGES.map((lang) => ({ value: lang.code, name: lang.name }));

/** Sponsoring : prix HT de la grille (src/lib/billing/plans.ts). */
const SPONSORSHIP_PRICES = Object.fromEntries(
  Object.entries(SPONSORSHIP).map(([key, s]) => [key, { amount: s.priceHT, label: s.label }]),
);

const SALARY_TYPES = [
  { value: "selon_profil", label: "Selon profil", vacations: false },
  { value: "hourly", label: "Taux horaire", vacations: true },
  { value: "monthly_fixed", label: "Salaire mensuel fixe", vacations: false },
  { value: "annual_fixed", label: "Salaire annuel fixe", vacations: false },
  { value: "monthly_range", label: "Fourchette mensuelle", vacations: false },
  { value: "annual_range", label: "Fourchette annuelle", vacations: false },
];

const longDate = (iso) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const hhmm = (t) => (t ? String(t).slice(0, 5) : "");
const euros = (n) => `${Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;
const categoryLabel = (id) => {
  const c = CATEGORY.find((x) => x.id === id);
  return c ? `${c.acronym} — ${c.name}` : "";
};

function salarySummary(form) {
  switch (form.salary_type) {
    case "hourly": {
      const hours =
        form.work_hours_type === "jour" && form.daily_hours
          ? ` · ${form.daily_hours} h par jour`
          : form.weekly_hours
            ? ` · ${form.weekly_hours} h par semaine`
            : "";
      return form.salary_hourly ? `${euros(form.salary_hourly)} brut de l'heure${hours}` : "";
    }
    case "monthly_fixed":
      return form.salary_monthly_fixed ? `${euros(form.salary_monthly_fixed)} brut par mois` : "";
    case "annual_fixed":
      return form.salary_annual_fixed ? `${euros(form.salary_annual_fixed)} brut par an` : "";
    case "monthly_range":
      return form.salary_monthly_min && form.salary_monthly_max
        ? `${euros(form.salary_monthly_min)} à ${euros(form.salary_monthly_max)} brut par mois`
        : "";
    case "annual_range":
      return form.salary_annual_min && form.salary_annual_max
        ? `${euros(form.salary_annual_min)} à ${euros(form.salary_annual_max)} brut par an`
        : "";
    default:
      return "Selon profil";
  }
}

// ─── Briques ──────────────────────────────────────────────────────────────────

/** Groupe de champs (surface unique, façon réglages iOS). */
function Group({ title, description, optional, children, className }) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 sm:p-5", className)}>
      {(title || description) && (
        <header className="flex flex-col gap-0.5">
          {title && (
            <h3 className="font-semibold text-[0.9375rem] tracking-[-0.01em]">
              {title}
              {optional && <span className="ml-1.5 font-normal text-muted-foreground text-xs">facultatif</span>}
            </h3>
          )}
          {description && <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

function Field({ label, htmlFor, error, hint, required, children, className }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <Label htmlFor={htmlFor} className="font-medium text-sm">
          {label}
          {required && (
            <span className="text-muted-foreground" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </Label>
      )}
      {children}
      {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
      {error && (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Choix exclusif en cartes (contrat, temps de travail…), retour immédiat à l'appui. */
function Choice({ label, value, onChange, options, columns = 2 }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid gap-2", columns === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-h-11 flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left text-sm outline-none transition-[color,background-color,border-color,transform] duration-150 focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.98] active:duration-0 [-webkit-tap-highlight-color:transparent]",
              active
                ? "border-primary bg-primary/5 font-medium text-primary ring-1 ring-primary"
                : "border-border/80 hover:bg-muted/60",
            )}
          >
            <span>{o.label}</span>
            {o.hint && (
              <span className={cn("text-xs", active ? "text-primary/80" : "text-muted-foreground")}>{o.hint}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SwitchRow({ id, title, description, checked, onChange, disabled }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id} className="flex cursor-pointer flex-col items-start gap-0.5 font-normal">
        <span className="font-medium text-sm">{title}</span>
        {description && <span className="text-muted-foreground text-xs">{description}</span>}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

function Chip({ children, onRemove, removeLabel }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/20 bg-primary/10 py-1 pr-1.5 pl-2.5 text-primary text-xs">
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="grid size-5 shrink-0 place-items-center rounded-full text-primary/70 hover:bg-primary/15 hover:text-primary"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

function MultiSelect({ id, groups, flatOptions, selected, onChange, placeholder }) {
  const [selectKey, setSelectKey] = useState(0);
  const selectedSet = new Set(selected);
  const allOptions = groups ? groups.flatMap((g) => g.items) : (flatOptions ?? []);
  const hasAvailable = allOptions.some((o) => !selectedSet.has(o.value));

  function add(val) {
    if (!selectedSet.has(val)) {
      onChange([...selected, val]);
      setSelectKey((k) => k + 1);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {hasAvailable && (
        <Select key={selectKey} onValueChange={add}>
          <SelectTrigger id={id} className="h-10 w-full text-sm">
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {groups
              ? groups.map((group) => {
                  const available = group.items.filter((i) => !selectedSet.has(i.value));
                  if (!available.length) return null;
                  return (
                    <div key={group.label}>
                      <p className="px-2 pt-2 pb-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide">
                        {group.label}
                      </p>
                      {available.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          <span className="font-semibold">{item.value}</span>
                          {item.name && <span className="text-muted-foreground"> — {item.name}</span>}
                        </SelectItem>
                      ))}
                    </div>
                  );
                })
              : (flatOptions ?? [])
                  .filter((o) => !selectedSet.has(o.value))
                  .map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="font-semibold">{opt.value}</span>
                      {opt.name && <span className="text-muted-foreground"> — {opt.name}</span>}
                    </SelectItem>
                  ))}
          </SelectContent>
        </Select>
      )}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((val) => {
            const opt = allOptions.find((o) => o.value === val);
            return (
              <Chip
                key={val}
                onRemove={() => onChange(selected.filter((v) => v !== val))}
                removeLabel={`Retirer ${val}`}
              >
                <span className="font-semibold">{val}</span>
                {opt?.name && <span className="text-primary/70"> — {opt.name}</span>}
              </Chip>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ArrayInput({ id, placeholder, items, onAdd, onRemove, addLabel }) {
  const [current, setCurrent] = useState("");

  function add() {
    const trimmed = current.trim();
    if (!trimmed) return;
    onAdd(capitalizeFirst(trimmed));
    setCurrent("");
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          id={id}
          className="h-10"
          placeholder={placeholder}
          value={current}
          autoCapitalize="sentences"
          onChange={(e) => formatInput(e, capitalizeFirst, setCurrent)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add} disabled={!current.trim()} className="h-10 shrink-0">
          <Plus className="size-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{addLabel}</span>
        </Button>
      </div>
      {items.length > 0 && (
        <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/60">
          {items.map((item, i) => (
            <li key={`${item}-${i}`} className="flex items-start gap-2.5 px-3 py-2 text-sm">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{item}</span>
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`Retirer « ${item} »`}
                className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Ligne du récapitulatif. */
function RecapRow({ label, children }) {
  if (children == null || children === "" || (Array.isArray(children) && children.length === 0)) return null;
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

function RecapSection({ step, onEdit, children }) {
  return (
    <section className="rounded-2xl border border-border/60 bg-card px-4 py-3 sm:px-5">
      <header className="flex items-center justify-between gap-3 border-border/60 border-b pb-2.5">
        <h3 className="font-semibold text-[0.9375rem] tracking-[-0.01em]">{STEPS[step - 1].title}</h3>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 gap-1.5 rounded-full"
          onClick={() => onEdit(step)}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          Modifier
          <span className="sr-only"> : {STEPS[step - 1].title}</span>
        </Button>
      </header>
      <dl className="divide-y divide-border/60">{children}</dl>
    </section>
  );
}

// ─── Formulaire ───────────────────────────────────────────────────────────────

export function JobForm({
  companyId,
  initialData,
  lastMinuteCredits = 0,
  onCreditsUsed,
  onSaved,
  onCancel,
  onCheckout,
  onDirtyChange,
  onBusyChange,
}) {
  const isEdit = !!initialData;
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSponsored, setIsSponsored] = useState(false);
  const [sponsorshipDuration, setSponsorshipDuration] = useState(null);
  const [step, setStep] = useState(1);
  const [visited, setVisited] = useState(() => new Set(isEdit ? STEPS.map((s) => s.id) : [1]));
  const direction = useRef(1);
  const scroller = useRef(null);

  const [form, setForm] = useState({
    title: initialData?.title ?? "",
    category: initialData?.category ?? "",
    description: initialData?.description ?? "",
    isLastMinute: initialData?.isLastMinute ?? false,
    // Localisation
    city: initialData?.city ?? "",
    postcode: initialData?.postcode ?? "",
    department_code: initialData?.department_code ?? "",
    // Contrat
    contract_type: initialData?.contract_type ?? "cdi",
    work_time: initialData?.work_time ?? "fulltime",
    work_schedule: initialData?.work_schedule ?? "",
    start_date: initialData?.start_date ?? "",
    end_date: initialData?.end_date ?? "",
    start_date_asap: initialData?.start_date_asap ?? false,
    start_time: hhmm(initialData?.start_time),
    end_time: hhmm(initialData?.end_time),
    date_mode: initialData?.date_mode ?? "dates",
    vacations: parseList(initialData?.vacations),
    // Rémunération
    salary_type: initialData?.salary_type ?? "selon_profil",
    salary_hourly: initialData?.salary_hourly ?? "",
    salary_monthly_fixed: initialData?.salary_monthly_fixed ?? "",
    salary_annual_fixed: initialData?.salary_annual_fixed ?? "",
    salary_monthly_min: initialData?.salary_monthly_min ?? "",
    salary_monthly_max: initialData?.salary_monthly_max ?? "",
    salary_annual_min: initialData?.salary_annual_min ?? "",
    salary_annual_max: initialData?.salary_annual_max ?? "",
    weekly_hours: initialData?.weekly_hours ?? "",
    daily_hours: initialData?.daily_hours ?? "",
    work_hours_type: initialData?.work_hours_type ?? "semaine",
    // Listes
    missions: parseList(initialData?.missions),
    searched_profile: parseList(initialData?.searched_profile),
    diplomas_required: parseList(initialData?.diplomas_required),
    certifications_required: parseList(initialData?.certifications_required),
    cnaps_required: parseList(initialData?.cnaps_required),
    driving_licenses: parseList(initialData?.driving_licenses),
    languages: parseList(initialData?.languages),
    reimbursements: parseList(initialData?.reimbursements),
    packed_lunch: initialData?.packed_lunch ?? false,
    accommodations: initialData?.accommodations ?? false,
    // Statut
    status: initialData?.status ?? "published",
  });

  // Fermeture : confirmation seulement si quelque chose a été saisi ou modifié
  const [initialSnapshot] = useState(() => JSON.stringify(form));
  const dirty = JSON.stringify(form) !== initialSnapshot || isSponsored;
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  useEffect(() => onBusyChange?.(saving), [saving, onBusyChange]);

  const [newVacation, setNewVacation] = useState({ date: "", start_time: "", end_time: "" });
  const [postcodeSearch, setPostcodeSearch] = useState(initialData?.postcode ?? "");
  const [cityOptions, setCityOptions] = useState([]);
  const [cityLoading, setCityLoading] = useState(false);

  async function searchCities(postcode) {
    setCityLoading(true);
    setCityOptions([]);
    try {
      const { data: cached } = await supabase.from("cities").select("*").eq("postcode", postcode);
      if (cached && cached.length > 0) {
        setCityOptions(cached);
        return;
      }
      const res = await fetch(
        `https://geo.api.gouv.fr/communes?codePostal=${postcode}&fields=nom,code,codeDepartement,codeRegion&geometry=centre&format=geojson`,
      );
      const json = await res.json();
      const normalized = (json.features ?? []).map((f) => ({
        postcode,
        code: f.properties.code,
        nom: f.properties.nom,
        department_code: f.properties.codeDepartement,
        region_code: f.properties.codeRegion,
        latitude: f.geometry?.coordinates?.[1] ?? null,
        longitude: f.geometry?.coordinates?.[0] ?? null,
      }));
      for (const city of normalized) {
        supabase
          .from("cities")
          .upsert(city, { onConflict: "code" })
          .then(() => undefined);
      }
      setCityOptions(normalized);
    } catch {
      setCityOptions([]);
    } finally {
      setCityLoading(false);
    }
  }

  function selectCity(city) {
    setForm((prev) => ({ ...prev, city: city.nom, postcode: postcodeSearch, department_code: city.department_code }));
    setCityOptions([]);
    setErrors((e) => ({ ...e, city: undefined }));
  }

  function update(field, value) {
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
    setForm((prev) => {
      if (field === "contract_type" && value === "cdi") {
        return { ...prev, [field]: value, date_mode: "dates", vacations: [], end_date: "" };
      }
      if (field === "date_mode" && value === "vacations") {
        return { ...prev, date_mode: value, salary_type: "hourly", work_hours_type: "jour", weekly_hours: "" };
      }
      if (field === "date_mode" && value === "dates") {
        return { ...prev, date_mode: value, vacations: [] };
      }
      if (field === "work_hours_type") {
        return { ...prev, [field]: value, weekly_hours: "", daily_hours: "" };
      }
      return { ...prev, [field]: value };
    });
  }

  const addToList = (field, value) => setForm((prev) => ({ ...prev, [field]: [...prev[field], value] }));
  const removeFromList = (field, index) =>
    setForm((prev) => ({ ...prev, [field]: prev[field].filter((_, i) => i !== index) }));

  function addVacation() {
    if (!newVacation.date || !newVacation.start_time || !newVacation.end_time) return;
    if (form.vacations.length >= 7) return;
    setForm((prev) => ({
      ...prev,
      vacations: [...prev.vacations, { ...newVacation }].sort((a, b) => new Date(a.date) - new Date(b.date)),
    }));
    setErrors((e) => ({ ...e, vacations: undefined }));
    setNewVacation({ date: "", start_time: "", end_time: "" });
  }

  // ── Navigation ──────────────────────────────────────────────────────────────

  function show(target) {
    if (target === step) return;
    direction.current = target > step ? 1 : -1;
    setStep(target);
    setVisited((v) => new Set(v).add(target));
    scroller.current?.scrollTo({ top: 0 });
  }

  /** Vérifie les étapes `from` à `to` ; s'arrête sur la première incomplète. */
  function checkSteps(from, to) {
    for (let s = from; s <= to; s++) {
      const errs = stepErrors(s, form);
      if (Object.keys(errs).length) {
        setErrors((e) => ({ ...e, ...errs }));
        show(s);
        toast.error(Object.keys(errs).length > 1 ? "Informations manquantes" : "Information manquante", {
          description: Object.values(errs).join(" · "),
        });
        return false;
      }
    }
    return true;
  }

  function goTo(target) {
    if (target <= step || isEdit) return show(target);
    if (checkSteps(step, target - 1)) show(target);
  }

  const next = () => goTo(step + 1);
  const back = () => show(Math.max(1, step - 1));

  // ── Enregistrement (règles inchangées) ──────────────────────────────────────

  async function save() {
    if (!checkSteps(1, FORM_STEPS)) return;
    if (isSponsored && !sponsorshipDuration) {
      show(1);
      toast.error("Choisissez une durée de sponsoring.");
      return;
    }
    setSaving(true);

    const { region, region_code } = getRegionFromDeptCode(form.department_code);
    const dept = departements.find((d) => d.code === form.department_code);
    const isVacMode = isVacationsOf(form);

    const payload = {
      title: capitalizeFirst(form.title.trim()),
      category: form.category,
      description: capitalizeSentences(form.description.trim()) || null,
      isLastMinute: isEdit ? !!initialData?.isLastMinute : form.isLastMinute && lastMinuteCredits > 0,
      city: form.city,
      postcode: form.postcode || null,
      department_code: form.department_code,
      department: dept?.nom ?? "",
      region,
      region_code,
      contract_type: form.contract_type,
      work_time: form.work_time || null,
      work_schedule: form.work_schedule || null,
      start_date: isVacMode ? null : form.start_date || null,
      end_date: isVacMode ? null : form.end_date || null,
      start_date_asap: form.start_date_asap,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      date_mode: form.date_mode,
      vacations: isVacMode ? cleanArray(form.vacations) : null,
      salary_type: form.salary_type || null,
      salary_hourly: form.salary_hourly === "" ? null : Number(form.salary_hourly),
      salary_monthly_fixed: form.salary_monthly_fixed === "" ? null : Number(form.salary_monthly_fixed),
      salary_annual_fixed: form.salary_annual_fixed === "" ? null : Number(form.salary_annual_fixed),
      salary_monthly_min: form.salary_monthly_min === "" ? null : Number(form.salary_monthly_min),
      salary_monthly_max: form.salary_monthly_max === "" ? null : Number(form.salary_monthly_max),
      salary_annual_min: form.salary_annual_min === "" ? null : Number(form.salary_annual_min),
      salary_annual_max: form.salary_annual_max === "" ? null : Number(form.salary_annual_max),
      weekly_hours: form.weekly_hours === "" ? null : Number(form.weekly_hours),
      daily_hours: form.daily_hours === "" ? null : Number(form.daily_hours),
      work_hours_type: form.work_hours_type || null,
      missions: cleanArray(form.missions),
      searched_profile: cleanArray(form.searched_profile),
      diplomas_required: cleanArray(form.diplomas_required),
      certifications_required: cleanArray(form.certifications_required),
      cnaps_required: cleanArray(form.cnaps_required),
      driving_licenses: cleanArray(form.driving_licenses),
      languages: cleanArray(form.languages),
      reimbursements: cleanArray(form.reimbursements),
      packed_lunch: form.packed_lunch,
      accommodations: form.accommodations,
      company_id: companyId,
      status: !isEdit && form.isLastMinute && lastMinuteCredits === 0 ? "draft" : form.status,
    };

    let result;
    if (isEdit) {
      result = await supabase
        .from("jobs")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", initialData.id)
        .select("*")
        .single();
    } else {
      result = await supabase.from("jobs").insert(payload).select("*").single();
    }

    if (result.error || !result.data) {
      setSaving(false);
      // Refus métier de la base (crédit Last Minute épuisé, limite de formule…)
      toast.error(
        result.error?.code === "P0001" && result.error.message
          ? result.error.message
          : "L'enregistrement de l'offre a échoué.",
      );
      return;
    }

    const savedJob = result.data;
    const isNew = !isEdit;
    logActivity(companyId, isNew ? "job_create" : "job_update", { jobId: savedJob.id, jobTitle: savedJob.title });

    // Last Minute : le crédit est débité en base à la publication
    // (migration 20270115090000 de l'app), une seule fois par offre
    if (!isEdit && savedJob.isLastMinute && savedJob.status === "published") {
      logActivity(companyId, "job_credit_used", { jobId: savedJob.id, jobTitle: savedJob.title });
      onCreditsUsed?.();
    }

    // Last Minute sans crédit : paiement d'un crédit à l'unité (page de paiement)
    if (!isEdit && form.isLastMinute && lastMinuteCredits === 0) {
      const opened = await onCheckout?.(
        "/api/stripe/create-lastminute-oneshot",
        { companyId, jobId: savedJob.id },
        { title: "Publier votre offre Last Minute" },
      );
      if (opened) {
        setSaving(false);
        onSaved(savedJob, isNew);
        return;
      }
    }

    // Sponsoring : paiement sur la page de paiement (création ou modification)
    if (isSponsored && sponsorshipDuration) {
      logActivity(companyId, "job_sponsor", {
        jobId: savedJob.id,
        jobTitle: savedJob.title,
        duration: sponsorshipDuration,
      });
      const opened = await onCheckout?.(
        "/api/stripe/create-sponsorship-session",
        { companyId, jobId: savedJob.id, duration: sponsorshipDuration },
        { title: "Sponsoriser votre annonce" },
      );
      if (opened) {
        setSaving(false);
        onSaved(savedJob, isNew);
        return;
      }
    }

    setSaving(false);
    onSaved(savedJob, isNew);
  }

  function onSubmit(e) {
    e.preventDefault();
    // Entrée dans un champ : étape suivante ; publication seulement depuis le récapitulatif
    if (step < RECAP_STEP) next();
    else save();
  }

  // ── Rendu ───────────────────────────────────────────────────────────────────

  const isVacationsMode = isVacationsOf(form);
  const paysNow = isSponsored || (!isEdit && form.isLastMinute && lastMinuteCredits === 0);
  const stepDone = (s) => visited.has(s) && s !== step && Object.keys(stepErrors(s, form)).length === 0;
  const current = STEPS[step - 1];
  const dept = departements.find((d) => d.code === form.department_code);

  const submitLabel = saving ? (
    <>
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      {paysNow ? "Ouverture du paiement…" : "Enregistrement…"}
    </>
  ) : isSponsored && sponsorshipDuration ? (
    <>
      <Sparkles className="size-4" aria-hidden="true" />
      {isEdit ? "Enregistrer" : "Publier"} et sponsoriser · {ht(SPONSORSHIP_PRICES[sponsorshipDuration]?.amount ?? 0)}
    </>
  ) : isEdit ? (
    "Enregistrer les modifications"
  ) : form.isLastMinute && lastMinuteCredits === 0 ? (
    <>
      <Zap className="size-4" aria-hidden="true" />
      Publier et payer · {ht(LAST_MINUTE.unitHT)}
    </>
  ) : form.status === "draft" ? (
    "Enregistrer le brouillon"
  ) : (
    "Publier l'offre"
  );

  return (
    <MotionConfig reducedMotion="user">
      <form onSubmit={onSubmit} className="flex h-full min-h-0 flex-col md:flex-row" noValidate>
        {/* ── Étapes (ordinateur) ─────────────────────────────────────────── */}
        <aside className="hidden w-64 shrink-0 flex-col gap-6 border-border/60 border-r bg-muted/40 p-5 md:flex lg:w-72">
          <div>
            <p className="font-semibold text-[1.0625rem] tracking-[-0.01em]">
              {isEdit ? "Modifier l'offre" : "Nouvelle offre"}
            </p>
            <p className="mt-0.5 truncate text-muted-foreground text-sm">
              {form.title.trim() || "Offre d'emploi sans titre"}
            </p>
          </div>
          <nav aria-label="Étapes de l'offre">
            <ol className="flex flex-col gap-1">
              {STEPS.map((s) => {
                const active = s.id === step;
                const done = stepDone(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => goTo(s.id)}
                      aria-current={active ? "step" : undefined}
                      className={cn(
                        "relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0",
                        active
                          ? "text-foreground"
                          : "text-muted-foreground hover:bg-background/70 hover:text-foreground",
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="job-form-step"
                          transition={SPRING}
                          className="absolute inset-0 rounded-xl bg-background shadow-sm ring-1 ring-black/5 dark:bg-accent dark:ring-white/10"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={cn(
                          "relative grid size-6 shrink-0 place-items-center rounded-full font-semibold text-xs tabular-nums",
                          active
                            ? "bg-primary text-primary-foreground"
                            : done
                              ? "bg-primary/15 text-primary"
                              : "bg-foreground/5",
                        )}
                        aria-hidden="true"
                      >
                        {done ? <Check className="size-3.5" /> : s.id === RECAP_STEP ? "✓" : s.id}
                      </span>
                      <span className="relative min-w-0">
                        <span className="block truncate font-medium text-sm">{s.title}</span>
                        <span className="block truncate text-xs opacity-80">{s.hint}</span>
                      </span>
                      {done && <span className="sr-only"> (complétée)</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          {!isEdit && (
            <p className="mt-auto text-muted-foreground text-xs leading-relaxed">
              Les champs marqués * sont obligatoires. Vous pourrez modifier l'offre après sa publication.
            </p>
          )}
        </aside>

        {/* ── Contenu ─────────────────────────────────────────────────────── */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex flex-col gap-3 border-border/60 border-b px-5 pt-5 pb-4 sm:px-8 sm:pt-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium text-muted-foreground text-[0.8125rem]">
                  {step === RECAP_STEP ? "Dernière vérification" : `Étape ${step} sur ${FORM_STEPS}`}
                  <span className="md:hidden"> · {isEdit ? "Modifier l'offre" : "Nouvelle offre"}</span>
                </p>
                <DialogTitle className="mt-0.5 font-bold text-[1.375rem] leading-tight tracking-[-0.02em]">
                  {current.title}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[0.9375rem]">{current.hint}</DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2 shrink-0 rounded-full"
                onClick={onCancel}
                disabled={saving}
                aria-label="Fermer"
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </div>
            <div
              role="progressbar"
              aria-label="Progression"
              aria-valuemin={1}
              aria-valuemax={FORM_STEPS}
              aria-valuenow={Math.min(step, FORM_STEPS)}
              className="flex gap-1.5"
            >
              {STEPS.slice(0, FORM_STEPS).map((s) => (
                <span key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10">
                  <motion.span
                    className="block h-full origin-left rounded-full bg-primary"
                    initial={false}
                    animate={{ scaleX: s.id <= step ? 1 : 0 }}
                    transition={SPRING}
                  />
                </span>
              ))}
            </div>
          </header>

          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <AnimatePresence mode="wait" initial={false} custom={direction.current}>
              <motion.div
                key={step}
                custom={direction.current}
                variants={{
                  enter: (dir) => ({ opacity: 0, x: dir * 24 }),
                  center: { opacity: 1, x: 0, transition: SPRING },
                  exit: (dir) => ({ opacity: 0, x: dir * -24, transition: { duration: 0.12, ease: "easeIn" } }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-5 py-6 sm:px-8"
              >
                {step === 1 && (
                  <>
                    <Group title="L'offre">
                      <Field label="Intitulé du poste" htmlFor="job-title" required error={errors.title}>
                        <Input
                          id="job-title"
                          className="h-10"
                          placeholder="Agent de sécurité H/F"
                          autoCapitalize="sentences"
                          aria-invalid={!!errors.title}
                          value={form.title}
                          onChange={(e) => formatInput(e, capitalizeFirst, (v) => update("title", v))}
                        />
                      </Field>
                      <Field label="Catégorie" htmlFor="job-category" required error={errors.category}>
                        <Select value={form.category} onValueChange={(v) => update("category", v)}>
                          <SelectTrigger
                            id="job-category"
                            className="h-10 w-full text-sm"
                            aria-invalid={!!errors.category}
                          >
                            <SelectValue placeholder="Choisir une catégorie" />
                          </SelectTrigger>
                          <SelectContent className="max-h-80">
                            {Object.entries(GROUPED_CATEGORIES).map(([groupKey, items]) => (
                              <div key={groupKey}>
                                <p className="px-2 pt-2 pb-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide">
                                  {CATEGORY_GROUP_LABELS[groupKey] ?? groupKey}
                                </p>
                                {items.map((cat) => (
                                  <SelectItem key={cat.id} value={cat.id}>
                                    <span className="font-semibold">{cat.acronym}</span> — {cat.name}
                                  </SelectItem>
                                ))}
                              </div>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </Group>

                    {(!isEdit || !initialData?.isLastMinute) && (
                      <Group title="Mise en avant" optional description="Pour être vu plus vite par les candidats.">
                        <div className="grid gap-3 lg:grid-cols-2">
                          {!isEdit && (
                            <div
                              className={cn(
                                "flex flex-col gap-3 rounded-xl border p-3.5 transition-[opacity,border-color]",
                                form.isLastMinute ? "border-amber-500/50 bg-amber-500/5" : "border-border/60",
                                isSponsored && "opacity-50",
                              )}
                            >
                              <div className="flex items-start gap-3">
                                <Zap className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
                                <div className="flex-1">
                                  <SwitchRow
                                    id="job-last-minute"
                                    title="Offre Last Minute"
                                    description="Badge urgence, pour une mission qui commence bientôt"
                                    checked={form.isLastMinute}
                                    disabled={isSponsored}
                                    onChange={(v) => {
                                      update("isLastMinute", v);
                                      if (v) {
                                        setIsSponsored(false);
                                        setSponsorshipDuration(null);
                                      }
                                    }}
                                  />
                                </div>
                              </div>
                              {form.isLastMinute && (
                                <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-800 text-xs leading-relaxed dark:text-amber-300">
                                  {lastMinuteCredits > 0 ? (
                                    <>
                                      <strong>1 crédit sera utilisé</strong> à la publication. Solde :{" "}
                                      {lastMinuteCredits} crédit{lastMinuteCredits > 1 ? "s" : ""}.
                                    </>
                                  ) : (
                                    <>
                                      <strong>Aucun crédit disponible</strong> : 1 crédit à {ht(LAST_MINUTE.unitHT)} (
                                      {ttcOf(LAST_MINUTE.unitHT)}) sera payé à la publication. Moins cher en pack,
                                      depuis{" "}
                                      <a href="/dashboard/billing" className="underline underline-offset-2">
                                        Facturation
                                      </a>
                                      .
                                    </>
                                  )}
                                </p>
                              )}
                            </div>
                          )}

                          <div
                            className={cn(
                              "flex flex-col gap-3 rounded-xl border p-3.5 transition-[opacity,border-color]",
                              isSponsored ? "border-purple-500/50 bg-purple-500/5" : "border-border/60",
                              form.isLastMinute && "opacity-50",
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <Sparkles className="mt-0.5 size-4 shrink-0 text-purple-500" aria-hidden="true" />
                              <div className="flex-1">
                                <SwitchRow
                                  id="job-sponsored"
                                  title="Sponsoriser l'offre"
                                  description="En tête des listes pendant la durée choisie"
                                  checked={isSponsored}
                                  disabled={form.isLastMinute}
                                  onChange={(v) => {
                                    setIsSponsored(v);
                                    if (v) update("isLastMinute", false);
                                    if (!v) setSponsorshipDuration(null);
                                  }}
                                />
                              </div>
                            </div>
                            {isSponsored && (
                              <div className="flex flex-col gap-2">
                                <div
                                  role="radiogroup"
                                  aria-label="Durée du sponsoring"
                                  className="grid grid-cols-3 gap-2"
                                >
                                  {Object.entries(SPONSORSHIP_PRICES).map(([key, { amount, label }]) => {
                                    const active = sponsorshipDuration === key;
                                    return (
                                      <button
                                        key={key}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        onClick={() => setSponsorshipDuration(key)}
                                        className={cn(
                                          "flex flex-col items-center rounded-xl border px-2 py-2 text-center outline-none transition-[color,background-color,border-color,transform] focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] active:duration-0",
                                          active
                                            ? "border-purple-500 bg-purple-500/10 text-purple-700 ring-1 ring-purple-500 dark:text-purple-300"
                                            : "border-border/80 text-muted-foreground hover:bg-muted/60",
                                        )}
                                      >
                                        <span className="font-semibold text-sm">{label}</span>
                                        <span className="text-xs tabular-nums">{ht(amount)}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                {!sponsorshipDuration && (
                                  <p className="text-muted-foreground text-xs">Choisissez une durée.</p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </Group>
                    )}
                  </>
                )}

                {step === 2 && (
                  <>
                    <Group title="Lieu de la mission">
                      <Field
                        label="Code postal"
                        htmlFor="job-postcode"
                        required
                        error={!form.city ? errors.city : null}
                      >
                        <div className="relative">
                          <Input
                            id="job-postcode"
                            className="h-10 pr-9"
                            inputMode="numeric"
                            autoComplete="postal-code"
                            placeholder="75001"
                            maxLength={5}
                            aria-invalid={!!errors.city && !form.city}
                            value={postcodeSearch}
                            onChange={(e) => {
                              const v = e.target.value.replace(/\D/g, "").slice(0, 5);
                              setPostcodeSearch(v);
                              if (v.length === 5) searchCities(v);
                              else setCityOptions([]);
                            }}
                          />
                          {cityLoading && (
                            <Loader2
                              className="absolute top-3 right-3 size-4 animate-spin text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </Field>
                      {cityOptions.length > 0 && (
                        <ul
                          className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60"
                          aria-label="Villes"
                        >
                          {cityOptions.map((city) => (
                            <li key={city.code}>
                              <button
                                type="button"
                                onClick={() => selectCity(city)}
                                className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-muted/60 active:bg-muted"
                              >
                                <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="font-medium">{city.nom}</span>
                                <span className="text-muted-foreground text-xs">({city.department_code})</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {form.city && (
                        <div className="flex items-center gap-2.5 rounded-xl bg-muted/60 px-3.5 py-2.5 text-sm">
                          <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            <span className="font-medium">{form.city}</span>
                            <span className="text-muted-foreground">
                              {" "}
                              · {form.postcode}
                              {dept && ` · ${dept.nom} (${form.department_code})`}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label="Changer de ville"
                            className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
                            onClick={() => {
                              setForm((prev) => ({ ...prev, city: "", postcode: "", department_code: "" }));
                              setPostcodeSearch("");
                              setCityOptions([]);
                            }}
                          >
                            <X className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </Group>

                    <Group title="Type de contrat">
                      <Choice
                        label="Type de contrat"
                        value={form.contract_type}
                        onChange={(v) => update("contract_type", v)}
                        options={[
                          { value: "cdi", label: "CDI", hint: "Durée indéterminée" },
                          { value: "cdd", label: "CDD", hint: "Durée déterminée ou vacations" },
                        ]}
                      />
                      {form.contract_type === "cdd" && (
                        <Field label="Planification">
                          <Choice
                            label="Planification"
                            value={form.date_mode}
                            onChange={(v) => update("date_mode", v)}
                            options={[
                              { value: "dates", label: "Dates de début et de fin" },
                              { value: "vacations", label: "Vacations", hint: "Jusqu'à 7 créneaux" },
                            ]}
                          />
                        </Field>
                      )}
                    </Group>

                    {!isVacationsMode ? (
                      <Group title="Dates">
                        {form.contract_type === "cdi" && (
                          <SwitchRow
                            id="job-asap"
                            title="Dès que possible"
                            description="Sans date de début précise"
                            checked={form.start_date_asap}
                            onChange={(v) => {
                              update("start_date_asap", v);
                              if (v) update("start_date", "");
                            }}
                          />
                        )}
                        {!form.start_date_asap && (
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Début" htmlFor="job-start" required error={errors.start_date}>
                              <Input
                                id="job-start"
                                type="date"
                                className="h-10"
                                aria-invalid={!!errors.start_date}
                                value={form.start_date}
                                onChange={(e) => update("start_date", e.target.value)}
                              />
                            </Field>
                            {form.contract_type === "cdd" && (
                              <Field label="Fin" htmlFor="job-end" required error={errors.end_date}>
                                <Input
                                  id="job-end"
                                  type="date"
                                  className="h-10"
                                  min={form.start_date || undefined}
                                  aria-invalid={!!errors.end_date}
                                  value={form.end_date}
                                  onChange={(e) => update("end_date", e.target.value)}
                                />
                              </Field>
                            )}
                          </div>
                        )}
                      </Group>
                    ) : (
                      <Group
                        title={`Vacations (${form.vacations.length}/7)`}
                        description="Chaque vacation : une date et ses horaires."
                      >
                        {errors.vacations && (
                          <p className="text-destructive text-xs" role="alert">
                            {errors.vacations}
                          </p>
                        )}
                        {form.vacations.length > 0 && (
                          <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/60">
                            {form.vacations.map((v, i) => (
                              <li key={`${v.date}-${i}`} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                                <span className="font-medium capitalize">{longDate(v.date)}</span>
                                <span className="text-muted-foreground tabular-nums">
                                  {hhmm(v.start_time)} – {hhmm(v.end_time)}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Retirer la vacation du ${longDate(v.date)}`}
                                  className="ml-auto grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  onClick={() =>
                                    setForm((p) => ({ ...p, vacations: p.vacations.filter((_, j) => j !== i) }))
                                  }
                                >
                                  <Trash2 className="size-3.5" aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        {form.vacations.length < 7 && (
                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                            <Field label="Date" htmlFor="vac-date">
                              <Input
                                id="vac-date"
                                type="date"
                                className="h-10"
                                value={newVacation.date}
                                onChange={(e) => setNewVacation((p) => ({ ...p, date: e.target.value }))}
                              />
                            </Field>
                            <div className="grid grid-cols-2 gap-3 sm:contents">
                              <Field label="Début" htmlFor="vac-start">
                                <Input
                                  id="vac-start"
                                  type="time"
                                  className="h-10"
                                  value={newVacation.start_time}
                                  onChange={(e) => setNewVacation((p) => ({ ...p, start_time: e.target.value }))}
                                />
                              </Field>
                              <Field label="Fin" htmlFor="vac-end">
                                <Input
                                  id="vac-end"
                                  type="time"
                                  className="h-10"
                                  value={newVacation.end_time}
                                  onChange={(e) => setNewVacation((p) => ({ ...p, end_time: e.target.value }))}
                                />
                              </Field>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              className="h-10"
                              onClick={addVacation}
                              disabled={!newVacation.date || !newVacation.start_time || !newVacation.end_time}
                            >
                              <Plus className="size-4" aria-hidden="true" />
                              Ajouter
                            </Button>
                          </div>
                        )}
                      </Group>
                    )}
                  </>
                )}

                {step === 3 && (
                  <>
                    {!isVacationsMode && (
                      <Group title="Temps de travail">
                        <Choice
                          label="Temps de travail"
                          value={form.work_time}
                          onChange={(v) => update("work_time", v)}
                          options={[
                            { value: "fulltime", label: "Temps plein" },
                            { value: "parttime", label: "Temps partiel" },
                          ]}
                        />
                        <Field label="Horaires">
                          <Choice
                            label="Horaires"
                            columns={4}
                            value={form.work_schedule}
                            onChange={(v) => update("work_schedule", v)}
                            options={[
                              { value: "", label: "Non précisé" },
                              { value: "daily", label: "Jour" },
                              { value: "nightly", label: "Nuit" },
                              { value: "variable", label: "Variables" },
                            ]}
                          />
                        </Field>
                        {(form.work_schedule === "daily" || form.work_schedule === "nightly") && (
                          <div className="grid grid-cols-2 gap-4">
                            <Field label="Début" htmlFor="job-start-time">
                              <Input
                                id="job-start-time"
                                type="time"
                                className="h-10"
                                value={form.start_time}
                                onChange={(e) => update("start_time", e.target.value)}
                              />
                            </Field>
                            <Field label="Fin" htmlFor="job-end-time">
                              <Input
                                id="job-end-time"
                                type="time"
                                className="h-10"
                                value={form.end_time}
                                onChange={(e) => update("end_time", e.target.value)}
                              />
                            </Field>
                          </div>
                        )}
                      </Group>
                    )}

                    <Group
                      title="Rémunération"
                      description={isVacationsMode ? "Les vacations sont rémunérées au taux horaire." : undefined}
                    >
                      <Field label="Type de rémunération" htmlFor="job-salary-type" required>
                        <Select value={form.salary_type} onValueChange={(v) => update("salary_type", v)}>
                          <SelectTrigger id="job-salary-type" className="h-10 w-full text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SALARY_TYPES.filter((t) => !isVacationsMode || t.vacations).map((t) => (
                              <SelectItem key={t.value} value={t.value}>
                                {t.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>

                      {form.salary_type === "selon_profil" && (
                        <p className="rounded-xl bg-muted/60 px-3.5 py-2.5 text-muted-foreground text-sm">
                          Le salaire sera fixé selon le profil du candidat.
                        </p>
                      )}

                      {form.salary_type === "hourly" && (
                        <>
                          <Field
                            label="Taux horaire brut (€)"
                            htmlFor="job-hourly"
                            required
                            error={errors.salary_hourly}
                          >
                            <Input
                              id="job-hourly"
                              type="number"
                              inputMode="decimal"
                              className="h-10"
                              placeholder="15,50"
                              step="0.01"
                              min="0"
                              aria-invalid={!!errors.salary_hourly}
                              value={form.salary_hourly}
                              onChange={(e) => update("salary_hourly", e.target.value)}
                            />
                          </Field>
                          {!isVacationsMode && (
                            <div className="grid gap-4 sm:grid-cols-2">
                              <Field label="Volume horaire">
                                <Choice
                                  label="Volume horaire"
                                  value={form.work_hours_type}
                                  onChange={(v) => update("work_hours_type", v)}
                                  options={[
                                    { value: "semaine", label: "Par semaine" },
                                    { value: "jour", label: "Par jour" },
                                  ]}
                                />
                              </Field>
                              {form.work_hours_type === "semaine" ? (
                                <Field label="Heures par semaine" htmlFor="job-weekly">
                                  <Input
                                    id="job-weekly"
                                    type="number"
                                    inputMode="numeric"
                                    className="h-10"
                                    placeholder="35"
                                    min="1"
                                    max="60"
                                    value={form.weekly_hours}
                                    onChange={(e) => update("weekly_hours", e.target.value)}
                                  />
                                </Field>
                              ) : (
                                <Field label="Heures par jour" htmlFor="job-daily">
                                  <Input
                                    id="job-daily"
                                    type="number"
                                    inputMode="numeric"
                                    className="h-10"
                                    placeholder="7"
                                    min="1"
                                    max="24"
                                    value={form.daily_hours}
                                    onChange={(e) => update("daily_hours", e.target.value)}
                                  />
                                </Field>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {form.salary_type === "monthly_fixed" && (
                        <Field
                          label="Salaire mensuel brut (€)"
                          htmlFor="job-monthly"
                          required
                          error={errors.salary_monthly_fixed}
                        >
                          <Input
                            id="job-monthly"
                            type="number"
                            inputMode="numeric"
                            className="h-10"
                            placeholder="2 500"
                            aria-invalid={!!errors.salary_monthly_fixed}
                            value={form.salary_monthly_fixed}
                            onChange={(e) => update("salary_monthly_fixed", e.target.value)}
                          />
                        </Field>
                      )}

                      {form.salary_type === "annual_fixed" && (
                        <Field
                          label="Salaire annuel brut (€)"
                          htmlFor="job-annual"
                          required
                          error={errors.salary_annual_fixed}
                        >
                          <Input
                            id="job-annual"
                            type="number"
                            inputMode="numeric"
                            className="h-10"
                            placeholder="35 000"
                            aria-invalid={!!errors.salary_annual_fixed}
                            value={form.salary_annual_fixed}
                            onChange={(e) => update("salary_annual_fixed", e.target.value)}
                          />
                        </Field>
                      )}

                      {(form.salary_type === "monthly_range" || form.salary_type === "annual_range") && (
                        <div className="flex flex-col gap-1.5">
                          <div className="grid grid-cols-2 gap-4">
                            {(form.salary_type === "monthly_range"
                              ? [
                                  ["salary_monthly_min", "Minimum (€ brut / mois)", "2 000"],
                                  ["salary_monthly_max", "Maximum (€ brut / mois)", "2 800"],
                                ]
                              : [
                                  ["salary_annual_min", "Minimum (€ brut / an)", "30 000"],
                                  ["salary_annual_max", "Maximum (€ brut / an)", "40 000"],
                                ]
                            ).map(([key, label, placeholder]) => (
                              <Field key={key} label={label} htmlFor={`job-${key}`} required>
                                <Input
                                  id={`job-${key}`}
                                  type="number"
                                  inputMode="numeric"
                                  className="h-10"
                                  placeholder={placeholder}
                                  aria-invalid={!!errors.salary_range}
                                  value={form[key]}
                                  onChange={(e) => {
                                    update(key, e.target.value);
                                    setErrors((er) => ({ ...er, salary_range: undefined }));
                                  }}
                                />
                              </Field>
                            ))}
                          </div>
                          {errors.salary_range && (
                            <p className="text-destructive text-xs" role="alert">
                              {errors.salary_range}
                            </p>
                          )}
                        </div>
                      )}
                    </Group>
                  </>
                )}

                {step === 4 && (
                  <>
                    <Group title="Description" optional>
                      <Field htmlFor="job-description">
                        <Textarea
                          id="job-description"
                          className="min-h-36 text-sm"
                          placeholder="Décrivez le poste et les responsabilités…"
                          autoCapitalize="sentences"
                          value={form.description}
                          onChange={(e) => formatInput(e, capitalizeSentences, (v) => update("description", v))}
                        />
                      </Field>
                    </Group>
                    <div className="grid gap-4 lg:grid-cols-2">
                      <Group title="Missions principales" optional>
                        <ArrayInput
                          id="job-missions"
                          addLabel="Ajouter"
                          placeholder="Ex. : contrôle des accès"
                          items={form.missions}
                          onAdd={(v) => addToList("missions", v)}
                          onRemove={(i) => removeFromList("missions", i)}
                        />
                      </Group>
                      <Group title="Profil recherché" optional>
                        <ArrayInput
                          id="job-profile"
                          addLabel="Ajouter"
                          placeholder="Ex. : sens du contact"
                          items={form.searched_profile}
                          onAdd={(v) => addToList("searched_profile", v)}
                          onRemove={(i) => removeFromList("searched_profile", i)}
                        />
                      </Group>
                    </div>
                    <Group title="Qualifications requises" optional description="Les candidats voient s'ils les ont.">
                      <Field label="Cartes professionnelles CNAPS" htmlFor="job-cnaps">
                        <MultiSelect
                          id="job-cnaps"
                          placeholder="Aucune"
                          flatOptions={CNAPS_OPTIONS}
                          selected={form.cnaps_required}
                          onChange={(v) => update("cnaps_required", v)}
                        />
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Diplômes" htmlFor="job-diplomas">
                          <MultiSelect
                            id="job-diplomas"
                            placeholder="Aucun"
                            groups={DIPLOMA_GROUPS}
                            selected={form.diplomas_required}
                            onChange={(v) => update("diplomas_required", v)}
                          />
                        </Field>
                        <Field label="Certifications" htmlFor="job-certifs">
                          <MultiSelect
                            id="job-certifs"
                            placeholder="Aucune"
                            groups={CERTIF_GROUPS}
                            selected={form.certifications_required}
                            onChange={(v) => update("certifications_required", v)}
                          />
                        </Field>
                      </div>
                    </Group>
                  </>
                )}

                {step === 5 && (
                  <>
                    <Group title="Exigences" optional>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Permis" htmlFor="job-licenses">
                          <MultiSelect
                            id="job-licenses"
                            placeholder="Aucun"
                            groups={DL_GROUPS}
                            selected={form.driving_licenses}
                            onChange={(v) => update("driving_licenses", v)}
                          />
                        </Field>
                        <Field label="Langues" htmlFor="job-languages">
                          <MultiSelect
                            id="job-languages"
                            placeholder="Aucune"
                            flatOptions={LANGUAGE_OPTIONS}
                            selected={form.languages}
                            onChange={(v) => update("languages", v)}
                          />
                        </Field>
                      </div>
                    </Group>
                    <Group title="Remboursements de frais" optional>
                      <ArrayInput
                        id="job-reimbursements"
                        addLabel="Ajouter"
                        placeholder="Ex. : frais de transport"
                        items={form.reimbursements}
                        onAdd={(v) => addToList("reimbursements", v)}
                        onRemove={(i) => removeFromList("reimbursements", i)}
                      />
                    </Group>
                    <Group title="Avantages" optional>
                      <div className="flex flex-col gap-4">
                        <SwitchRow
                          id="job-lunch"
                          title="Panier repas"
                          description="Panier repas fourni"
                          checked={form.packed_lunch}
                          onChange={(v) => update("packed_lunch", v)}
                        />
                        <SwitchRow
                          id="job-housing"
                          title="Hébergement"
                          description="Hébergement fourni"
                          checked={form.accommodations}
                          onChange={(v) => update("accommodations", v)}
                        />
                      </div>
                    </Group>
                  </>
                )}

                {step === RECAP_STEP && (
                  <>
                    <RecapSection step={1} onEdit={show}>
                      <RecapRow label="Intitulé">{form.title}</RecapRow>
                      <RecapRow label="Catégorie">{categoryLabel(form.category)}</RecapRow>
                      <RecapRow label="Mise en avant">
                        {form.isLastMinute && !isEdit
                          ? "Offre Last Minute"
                          : isSponsored && sponsorshipDuration
                            ? `Sponsorisée · ${SPONSORSHIP_PRICES[sponsorshipDuration]?.label}`
                            : isEdit && initialData?.isLastMinute
                              ? "Offre Last Minute"
                              : "Aucune"}
                      </RecapRow>
                    </RecapSection>
                    <RecapSection step={2} onEdit={show}>
                      <RecapRow label="Lieu">
                        {form.city ? `${form.city} (${form.postcode}${dept ? ` · ${dept.nom}` : ""})` : ""}
                      </RecapRow>
                      <RecapRow label="Contrat">
                        {form.contract_type === "cdi" ? "CDI" : isVacationsMode ? "CDD · vacations" : "CDD"}
                      </RecapRow>
                      {isVacationsMode ? (
                        <RecapRow label="Vacations">
                          <ul className="flex flex-col gap-0.5">
                            {form.vacations.map((v, i) => (
                              <li key={`${v.date}-${i}`} className="capitalize">
                                {longDate(v.date)} · {hhmm(v.start_time)} – {hhmm(v.end_time)}
                              </li>
                            ))}
                          </ul>
                        </RecapRow>
                      ) : (
                        <RecapRow label="Dates">
                          {form.start_date_asap
                            ? "Dès que possible"
                            : form.contract_type === "cdd"
                              ? `Du ${longDate(form.start_date)} au ${longDate(form.end_date)}`
                              : `À partir du ${longDate(form.start_date)}`}
                        </RecapRow>
                      )}
                    </RecapSection>
                    <RecapSection step={3} onEdit={show}>
                      {!isVacationsMode && (
                        <RecapRow label="Temps de travail">
                          {[
                            form.work_time === "parttime" ? "Temps partiel" : "Temps plein",
                            { daily: "de jour", nightly: "de nuit", variable: "horaires variables" }[
                              form.work_schedule
                            ],
                            (form.work_schedule === "daily" || form.work_schedule === "nightly") &&
                              form.start_time &&
                              form.end_time &&
                              `${hhmm(form.start_time)} – ${hhmm(form.end_time)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </RecapRow>
                      )}
                      <RecapRow label="Rémunération">{salarySummary(form)}</RecapRow>
                    </RecapSection>
                    <RecapSection step={4} onEdit={show}>
                      <RecapRow label="Description">
                        {form.description ? (
                          <p className="line-clamp-4 whitespace-pre-line">{form.description}</p>
                        ) : (
                          <span className="text-muted-foreground">Aucune</span>
                        )}
                      </RecapRow>
                      <RecapRow label="Missions">{form.missions.length ? form.missions.join(" · ") : null}</RecapRow>
                      <RecapRow label="Profil recherché">
                        {form.searched_profile.length ? form.searched_profile.join(" · ") : null}
                      </RecapRow>
                      <RecapRow label="Qualifications">
                        {[...form.cnaps_required, ...form.diplomas_required, ...form.certifications_required].length ? (
                          <span className="flex flex-wrap gap-1.5">
                            {[...form.cnaps_required, ...form.diplomas_required, ...form.certifications_required].map(
                              (q) => (
                                <Chip key={q}>{q}</Chip>
                              ),
                            )}
                          </span>
                        ) : null}
                      </RecapRow>
                    </RecapSection>
                    <RecapSection step={5} onEdit={show}>
                      <RecapRow label="Permis">
                        {form.driving_licenses.length ? form.driving_licenses.join(", ") : "Aucun"}
                      </RecapRow>
                      <RecapRow label="Langues">
                        {form.languages.length
                          ? form.languages.map((c) => LANGUAGE_OPTIONS.find((l) => l.value === c)?.name ?? c).join(", ")
                          : "Aucune"}
                      </RecapRow>
                      <RecapRow label="Frais remboursés">
                        {form.reimbursements.length ? form.reimbursements.join(" · ") : null}
                      </RecapRow>
                      <RecapRow label="Avantages">
                        {[form.packed_lunch && "Panier repas", form.accommodations && "Hébergement"]
                          .filter(Boolean)
                          .join(" · ") || "Aucun"}
                      </RecapRow>
                    </RecapSection>

                    {!(form.isLastMinute && lastMinuteCredits === 0 && !isEdit) && (
                      <Group title="Publication">
                        <Choice
                          label="Publication"
                          value={form.status === "draft" ? "draft" : "published"}
                          onChange={(v) => update("status", v)}
                          options={[
                            {
                              value: "published",
                              label: isEdit ? "En ligne" : "Publier maintenant",
                              hint: "Visible par les candidats",
                            },
                            { value: "draft", label: "Brouillon", hint: "Visible par vous seulement" },
                          ]}
                        />
                      </Group>
                    )}
                    {paysNow && (
                      <p className="px-1 text-muted-foreground text-xs leading-relaxed">
                        L'offre est enregistrée, puis la page de paiement s'ouvre.{" "}
                        {form.isLastMinute && !isEdit
                          ? "Elle est publiée en Last Minute dès le paiement reçu."
                          : "Le sponsoring démarre dès le paiement reçu."}
                      </p>
                    )}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <footer className="flex items-center gap-2 border-border/60 border-t bg-background/80 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-8">
            {step > 1 ? (
              <Button type="button" variant="ghost" className="rounded-full" onClick={back} disabled={saving}>
                <ChevronLeft className="size-4" aria-hidden="true" />
                Précédent
              </Button>
            ) : (
              <Button type="button" variant="ghost" className="rounded-full" onClick={onCancel} disabled={saving}>
                Annuler
              </Button>
            )}
            <div className="ml-auto flex items-center gap-2">
              {isEdit && step < RECAP_STEP && (
                <Button
                  type="button"
                  variant="outline"
                  className="hidden rounded-full sm:inline-flex"
                  onClick={save}
                  disabled={saving}
                >
                  {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  Enregistrer
                </Button>
              )}
              {step < RECAP_STEP ? (
                <Button type="submit" className="rounded-full">
                  {step === FORM_STEPS ? "Vérifier l'offre" : "Suivant"}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  className="rounded-full"
                  disabled={saving || (isSponsored && !sponsorshipDuration)}
                >
                  {submitLabel}
                </Button>
              )}
            </div>
          </footer>
        </div>
      </form>
    </MotionConfig>
  );
}

// ─── Grande modale ────────────────────────────────────────────────────────────

/**
 * Formulaire d'offre en grande modale (plein écran sur mobile). Fermer une saisie
 * en cours demande confirmation (croix, Échap, clic à côté, Annuler).
 */
export function JobFormDialog({ open, onOpenChange, ...formProps }) {
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) {
      setDirty(false);
      setConfirming(false);
    }
  }, [open]);

  function requestClose() {
    if (busy) return;
    if (dirty) setConfirming(true);
    else onOpenChange(false);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
        <DialogContent
          showCloseButton={false}
          className="flex h-dvh max-h-dvh w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-[min(880px,calc(100dvh-3rem))] sm:max-w-[min(1080px,calc(100vw-3rem))] sm:rounded-2xl sm:border sm:border-border/60 sm:shadow-2xl"
        >
          {/* Contenu démonté à la fermeture : formulaire neuf à chaque ouverture */}
          <JobForm {...formProps} onCancel={requestClose} onDirtyChange={setDirty} onBusyChange={setBusy} />
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Abandonner cette offre ?</AlertDialogTitle>
            <AlertDialogDescription>Ce que vous avez saisi ne sera pas enregistré.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la saisie</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                setConfirming(false);
                onOpenChange(false);
              }}
            >
              Abandonner
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
