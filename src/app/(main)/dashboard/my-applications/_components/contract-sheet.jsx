"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Check, ChevronLeft, ChevronRight, Info, MapPin, Plus, Send, Trash2 } from "lucide-react";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { departements } from "@/constants/departements";
import { regions } from "@/constants/regions";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/*
 * Panneau de génération d'un contrat (entreprise), en 5 étapes.
 * Principes : sections groupées façon réglages iOS, erreurs sous le champ,
 * étapes cliquables, transition orientée (avancer / reculer) par spring sans
 * rebond, et aucune saisie perdue à la fermeture.
 */

// ─── Constantes ──────────────────────────────────────────────────────────────

const CONTRACT_STEPS = ["Informations", "Poste & lieu", "Rémunération", "Clauses", "Récapitulatif"];
const CONTRACT_TYPES = ["CDI", "CDD", "CDD Vacations"];
const WEEK_DAYS_LIST = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const CDD_REASON_CODES = [
  { value: "remplacement", label: "Remplacement d'un salarié" },
  { value: "accroissement_temporaire", label: "Accroissement temporaire d'activité" },
  { value: "evenementiel", label: "Événementiel" },
  { value: "saisonnier", label: "Emploi saisonnier" },
];
const LOCATION_TYPES = [
  { value: "single", label: "Adresse unique" },
  { value: "multiple", label: "Plusieurs adresses" },
  { value: "zone", label: "Zone / région" },
];
/** Temps plein légal : 35 h × 52 semaines / 12 mois. */
const FULL_TIME_MONTHLY_HOURS = "151.67";

const INITIAL_CONTRACT_FORM = {
  contract_type: "",
  cdd_reason_code: "",
  contract_reason: "",
  start_date: null,
  end_date: null,
  total_hours: "",
  schedule_known: false,
  week_schedule: Object.fromEntries(WEEK_DAYS_LIST.map((d) => [d, { enabled: false, start: "", end: "" }])),
  vacations: [],
  work_location_name: "",
  work_location: "",
  work_location_type: "single",
  work_locations: [""],
  job_title: "",
  job_description: "",
  hourly_rate: "",
  meal_bonus: "",
  transport_bonus: "",
  night_bonus: "",
  sunday_bonus: "",
  holiday_bonus: "",
  overtime_rate: "",
  is_night: false,
  is_sunday: false,
  is_holiday: false,
  equipment_provided: false,
  equipment_details: "",
  trial_period: "",
  custom_clauses: "",
};

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };
const STEP_VARIANTS = {
  enter: (dir) => ({ x: dir * 32, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir * -32, opacity: 0 }),
};

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const hoursFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

// ─── Briques visuelles ───────────────────────────────────────────────────────

/** Section groupée : titre discret, une seule surface, séparateurs fins. */
function Group({ title, footer, children }) {
  return (
    <section className="flex flex-col gap-2">
      {title && (
        <h3 className="px-1 font-semibold text-muted-foreground text-xs uppercase tracking-[0.06em]">{title}</h3>
      )}
      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>*+*]:border-border/60 [&>*+*]:border-t">
        {children}
      </div>
      {footer && <p className="px-1 text-muted-foreground text-xs leading-relaxed">{footer}</p>}
    </section>
  );
}

/** Champ empilé (libellé, contrôle, aide ou erreur) dans une section. */
function Field({ label, field, required, hint, error, children, className }) {
  const labelId = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: groupe libellé dans une liste groupée (fieldset casse la mise en page)
    <div
      data-field={field}
      role="group"
      aria-labelledby={label ? labelId : undefined}
      className={cn("flex flex-col gap-2 px-4 py-3.5", className)}
    >
      {label && (
        <span id={labelId} className="font-medium text-sm">
          {label}
          {required && <span className="text-muted-foreground"> *</span>}
        </span>
      )}
      {children}
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-muted-foreground text-xs">{hint}</p>
      )}
    </div>
  );
}

/** Ligne avec interrupteur ; le détail s'affiche dessous quand il est activé. */
function ToggleRow({ label, description, checked, onCheckedChange, children }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-4 px-4 py-3.5">
        <div className="min-w-0">
          <p className="font-medium text-sm">{label}</p>
          {description && <p className="text-muted-foreground text-xs">{description}</p>}
        </div>
        <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={label} />
      </div>
      {checked && children && <div className="px-4 pb-3.5">{children}</div>}
    </div>
  );
}

/** Montant ou durée avec son unité affichée dans le champ. */
function UnitInput({ unit, invalid, ...props }) {
  return (
    <InputGroup aria-invalid={invalid || undefined}>
      <InputGroupInput
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        aria-invalid={invalid || undefined}
        {...props}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupText>{unit}</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}

/** Choix unique en pastilles (type de contrat, type de lieu). */
function ChoicePills({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: pastilles stylées, rôle radio explicite
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-full border px-4 py-1.5 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0",
              selected ? "border-primary bg-primary text-primary-foreground" : "border-border/80 hover:bg-muted",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Liste de suggestions (adresses, zones) sous un champ de recherche. */
function Suggestions({ items, onPick, renderItem }) {
  if (!items.length) return null;
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-popover shadow-sm">
      {items.map((item, i) => (
        <button
          // biome-ignore lint/suspicious/noArrayIndexKey: résultats sans identifiant stable
          key={i}
          type="button"
          onClick={() => onPick(item)}
          className="flex w-full items-center gap-2 border-border/60 border-b px-3 py-2 text-left text-sm outline-none transition-colors last:border-0 hover:bg-muted focus-visible:bg-muted active:bg-muted"
        >
          {renderItem ? renderItem(item) : item.label}
        </button>
      ))}
    </div>
  );
}

/** Étapes nommées : les étapes passées et la suivante validée sont cliquables. */
function Stepper({ step, onGoTo }) {
  return (
    <nav aria-label="Étapes du contrat" className="flex items-center gap-1.5">
      {CONTRACT_STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        return (
          <div
            key={label}
            className={cn("flex min-w-0 items-center gap-1.5", i < CONTRACT_STEPS.length - 1 && "flex-1")}
          >
            <button
              type="button"
              onClick={() => onGoTo(n)}
              aria-current={current ? "step" : undefined}
              aria-label={`Étape ${n} : ${label}`}
              className="group flex min-w-0 items-center gap-1.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0"
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full font-semibold text-xs tabular-nums transition-colors",
                  done && "bg-primary text-primary-foreground",
                  current && "bg-primary/10 text-primary ring-1 ring-primary",
                  !done && !current && "bg-muted text-muted-foreground group-hover:bg-muted/70",
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : n}
              </span>
              <span
                className={cn(
                  "truncate text-xs",
                  current ? "font-semibold text-foreground" : "hidden text-muted-foreground sm:inline",
                )}
              >
                {label}
              </span>
            </button>
            {i < CONTRACT_STEPS.length - 1 && (
              <span className={cn("h-px min-w-3 flex-1", done ? "bg-primary/60" : "bg-border")} aria-hidden="true" />
            )}
          </div>
        );
      })}
    </nav>
  );
}

// ─── Panneau ─────────────────────────────────────────────────────────────────

export function ContractSheet({ open, onClose, application, companyId, onContractSaved }) {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [existingContractId, setExistingContractId] = useState(null);
  const [existingContractStatus, setExistingContractStatus] = useState(null);
  const [submitting, setSubmitting] = useState(null); // "draft" | "published" | null
  const [form, setForm] = useState(INITIAL_CONTRACT_FORM);
  const [errors, setErrors] = useState({});
  const [confirmClose, setConfirmClose] = useState(false);

  const [singleAddressQuery, setSingleAddressQuery] = useState("");
  const [singleAddressResults, setSingleAddressResults] = useState([]);
  const [multiAddressQueries, setMultiAddressQueries] = useState([""]);
  const [multiAddressResults, setMultiAddressResults] = useState([[]]);
  const [zoneQuery, setZoneQuery] = useState("");
  const [zoneResults, setZoneResults] = useState([]);

  const contentRef = useRef(null);
  const snapshotRef = useRef(null);
  const searchTimers = useRef({});
  const searchSeq = useRef({});

  useEffect(() => {
    if (!open || !application) return;

    setStep(1);
    setDirection(1);
    setErrors({});
    setConfirmClose(false);
    setExistingContractId(null);
    setExistingContractStatus(null);
    setSingleAddressQuery("");
    setSingleAddressResults([]);
    setMultiAddressQueries([""]);
    setMultiAddressResults([[]]);
    setZoneQuery("");
    setZoneResults([]);
    snapshotRef.current = null;

    const loadForm = (next) => {
      setForm(next);
      snapshotRef.current = JSON.stringify(next);
    };

    async function load() {
      const isoToDate = (iso) => (iso ? new Date(iso) : null);
      const parseVacations = (raw) => {
        if (!raw || !Array.isArray(raw)) return [];
        return raw.map((v) => ({
          date: v.date ? new Date(v.date) : null,
          start_time: v.start_time || "",
          end_time: v.end_time || "",
        }));
      };

      const { data: existing } = await supabase
        .from("contracts")
        .select("*")
        .eq("apply_id", application.id)
        .in("status", ["draft", "published"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing) {
        setExistingContractId(existing.id);
        setExistingContractStatus(existing.status);
        const c = existing;
        const schedule = c.schedule || {};
        const wLocType = c.work_location_type || "single";
        let wLocs = [""];
        if (wLocType === "multiple") {
          try {
            wLocs = JSON.parse(c.work_location) || [""];
          } catch {
            wLocs = [""];
          }
        }
        const num = (v) => (v != null ? String(v) : "");
        loadForm({
          ...INITIAL_CONTRACT_FORM,
          contract_type: c.contract_type || "",
          cdd_reason_code: c.cdd_reason_code || "",
          contract_reason: c.contract_reason || "",
          start_date: isoToDate(c.start_date),
          end_date: isoToDate(c.end_date),
          total_hours: num(c.total_hours),
          schedule_known: schedule.schedule_known ?? false,
          week_schedule: schedule.week_schedule ?? INITIAL_CONTRACT_FORM.week_schedule,
          vacations: parseVacations(schedule.vacations),
          work_location: wLocType !== "multiple" ? c.work_location || "" : "",
          work_location_name: c.work_location_name || "",
          work_location_type: wLocType,
          work_locations: wLocs,
          job_title: c.job_title || "",
          job_description: c.job_description || "",
          hourly_rate: num(c.hourly_rate),
          meal_bonus: num(c.meal_bonus),
          transport_bonus: num(c.transport_bonus),
          night_bonus: num(c.night_bonus),
          sunday_bonus: num(c.sunday_bonus),
          holiday_bonus: num(c.holiday_bonus),
          overtime_rate: num(c.overtime_rate),
          is_night: c.is_night ?? false,
          is_sunday: c.is_sunday ?? false,
          is_holiday: c.is_holiday ?? false,
          equipment_provided: c.equipment_provided ?? false,
          equipment_details: c.equipment_details || "",
          trial_period: c.trial_period || "",
          custom_clauses: c.custom_clauses || "",
        });
        if (wLocType === "multiple" && wLocs.length > 0) {
          setMultiAddressQueries(wLocs);
          setMultiAddressResults(wLocs.map(() => []));
        }
        if (wLocType === "zone" && c.work_location) setZoneQuery(c.work_location);
        if (wLocType === "single" && c.work_location) setSingleAddressQuery(c.work_location);
        return;
      }

      const job = application.jobs;
      if (!job) {
        loadForm(INITIAL_CONTRACT_FORM);
        return;
      }
      const vacations = parseVacations(job.vacations);
      const isVacationsMode = job.date_mode === "vacations" && vacations.length > 0;
      const contractType = (() => {
        if (isVacationsMode) return "CDD Vacations";
        if (!job.contract_type) return "";
        const u = job.contract_type.toUpperCase();
        return u === "CDI" || u === "CDD" ? u : "";
      })();
      loadForm({
        ...INITIAL_CONTRACT_FORM,
        contract_type: contractType,
        start_date: isVacationsMode ? null : isoToDate(job.start_date),
        end_date: isVacationsMode ? null : isoToDate(job.end_date),
        job_title: job.title || "",
        hourly_rate: job.salary_hourly ? String(job.salary_hourly) : "",
        vacations,
        schedule_known: isVacationsMode || vacations.length > 0,
      });
    }
    load();
  }, [open, application]);

  // Annule les recherches d'adresse en attente quand le panneau se ferme
  useEffect(() => {
    if (open) return;
    for (const t of Object.values(searchTimers.current)) clearTimeout(t);
    searchTimers.current = {};
  }, [open]);

  const isDirty = snapshotRef.current !== null && JSON.stringify(form) !== snapshotRef.current;

  const clearError = (field) =>
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const { [field]: _removed, ...rest } = prev;
      return rest;
    });

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearError(field);
  };

  const updateWeekDay = (day, field, value) =>
    setForm((prev) => ({
      ...prev,
      week_schedule: {
        ...prev.week_schedule,
        [day]: { ...prev.week_schedule[day], [field]: value },
      },
    }));

  const addVacation = () =>
    setForm((prev) => ({
      ...prev,
      vacations: [...prev.vacations, { date: null, start_time: "", end_time: "" }],
    }));

  const removeVacation = (i) =>
    setForm((prev) => ({
      ...prev,
      vacations: prev.vacations.filter((_, idx) => idx !== i),
    }));

  const updateVacation = (i, field, value) =>
    setForm((prev) => {
      const next = [...prev.vacations];
      next[i] = { ...next[i], [field]: value };
      return { ...prev, vacations: next };
    });

  /** Recherche d'adresse après 250 ms de pause ; ignore les réponses dépassées. */
  function searchAddress(key, query, callback) {
    clearTimeout(searchTimers.current[key]);
    const seq = (searchSeq.current[key] ?? 0) + 1;
    searchSeq.current[key] = seq;
    if (!query || query.length < 3) {
      callback([]);
      return;
    }
    searchTimers.current[key] = setTimeout(async () => {
      try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=5`);
        const data = await res.json();
        if (searchSeq.current[key] !== seq) return;
        callback((data.features || []).map((f) => ({ label: f.properties.label })));
      } catch {
        if (searchSeq.current[key] === seq) callback([]);
      }
    }, 250);
  }

  function searchZone(query) {
    if (!query || query.length < 2) {
      setZoneResults([]);
      return;
    }
    const q = query.toLowerCase();
    const deps = departements
      .filter((d) => d.nom.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
      .slice(0, 4)
      .map((d) => ({ label: `${d.nom} (${d.code})`, type: "dep" }));
    const regs = regions
      .filter((r) => r.nom.toLowerCase().includes(q))
      .slice(0, 3)
      .map((r) => ({ label: `Région ${r.nom}`, type: "reg" }));
    setZoneResults([...deps, ...regs].slice(0, 6));
  }

  /** Erreurs d'une étape, par champ (vide si l'étape est valide). */
  function validateStep(n) {
    const e = {};
    if (n === 1) {
      if (!form.contract_type) e.contract_type = "Choisissez un type de contrat.";
      if (form.contract_type && form.contract_type !== "CDD Vacations" && !form.start_date)
        e.start_date = "La date de début est obligatoire.";
      if (form.contract_type === "CDD" && !form.end_date) e.end_date = "La date de fin est obligatoire pour un CDD.";
      if (["CDD", "CDD Vacations"].includes(form.contract_type) && !form.cdd_reason_code)
        e.cdd_reason_code = "Le motif de recours est obligatoire pour un CDD.";
      if (!form.total_hours?.trim()) e.total_hours = "Le nombre d'heures est obligatoire.";
    }
    if (n === 2) {
      if (!form.job_title.trim()) e.job_title = "L'intitulé du poste est obligatoire.";
      if (form.work_location_type === "multiple") {
        if (form.work_locations.every((a) => !a.trim())) e.work_location = "Saisissez au moins une adresse.";
      } else if (!form.work_location.trim()) {
        e.work_location = "Le lieu de travail est obligatoire.";
      }
      if (!form.job_description?.trim()) e.job_description = "La description des missions est obligatoire.";
    }
    if (n === 3) {
      if (!form.hourly_rate) e.hourly_rate = "Le taux horaire est obligatoire.";
    }
    return e;
  }

  const prefersReducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Affiche les erreurs et amène le premier champ concerné à l'écran. */
  function showErrors(stepErrors) {
    setErrors(stepErrors);
    requestAnimationFrame(() => {
      const first = contentRef.current?.querySelector(`[data-field="${Object.keys(stepErrors)[0]}"]`);
      if (!first) return;
      first.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      first.querySelector("input, textarea, button")?.focus({ preventScroll: true });
    });
  }

  function goTo(target) {
    if (target === step || target < 1 || target > CONTRACT_STEPS.length) return;
    // En avançant, chaque étape traversée doit être valide
    if (target > step) {
      for (let n = step; n < target; n++) {
        const stepErrors = validateStep(n);
        if (Object.keys(stepErrors).length) {
          if (n !== step) {
            setDirection(1);
            setStep(n);
          }
          showErrors(stepErrors);
          return;
        }
      }
    }
    setErrors({});
    setDirection(target > step ? 1 : -1);
    setStep(target);
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }

  async function handleSubmit(status) {
    setSubmitting(status);
    try {
      const formatDateISO = (d) => (d ? d.toISOString().split("T")[0] : null);
      const payload = {
        contract_type: form.contract_type,
        cdd_reason_code: form.cdd_reason_code || null,
        contract_reason: form.contract_reason || null,
        start_date: formatDateISO(form.start_date),
        end_date: formatDateISO(form.end_date),
        total_hours: form.total_hours ? parseFloat(form.total_hours) : null,
        schedule: {
          schedule_known: form.schedule_known,
          week_schedule: form.week_schedule,
          vacations: form.vacations,
        },
        work_location:
          form.work_location_type === "multiple"
            ? JSON.stringify(form.work_locations.filter((a) => a.trim()))
            : form.work_location,
        work_location_type: form.work_location_type,
        work_location_name: form.work_location_name || null,
        job_title: form.job_title,
        job_description: form.job_description || null,
        hourly_rate: form.hourly_rate ? parseFloat(form.hourly_rate) : null,
        overtime_rate: form.overtime_rate ? parseFloat(form.overtime_rate) : null,
        meal_bonus: form.meal_bonus ? parseFloat(form.meal_bonus) : null,
        transport_bonus: form.transport_bonus ? parseFloat(form.transport_bonus) : null,
        night_bonus: form.night_bonus ? parseFloat(form.night_bonus) : null,
        sunday_bonus: form.sunday_bonus ? parseFloat(form.sunday_bonus) : null,
        holiday_bonus: form.holiday_bonus ? parseFloat(form.holiday_bonus) : null,
        is_night: form.is_night,
        is_sunday: form.is_sunday,
        is_holiday: form.is_holiday,
        equipment_provided: form.equipment_provided,
        equipment_details: form.equipment_details || null,
        trial_period: form.trial_period || null,
        custom_clauses: form.custom_clauses || null,
        status,
      };

      let error;
      if (existingContractId) {
        ({ error } = await supabase
          .from("contracts")
          .update({
            ...payload,
            company_snapshot: application?.companies ?? null,
            candidate_snapshot: application?.profiles ?? null,
          })
          .eq("id", existingContractId));
      } else {
        ({ error } = await supabase.from("contracts").insert({
          ...payload,
          apply_id: application.id,
          job_id: application.jobs?.id ?? null,
          company_id: companyId,
          candidate_id: application.profiles?.id ?? null,
          company_snapshot: application?.companies ?? null,
          candidate_snapshot: application?.profiles ?? null,
          generated_at: new Date().toISOString(),
          isSigned: false,
          isProSigned: false,
        }));
      }
      if (error) throw error;

      if (!existingContractId) {
        logActivity(companyId, "contract_create", { applicationId: application.id });
      }

      if (status === "published" && existingContractStatus !== "published") {
        logActivity(companyId, "contract_send", { applicationId: application.id });
        const { error: evtError } = await supabase.from("application_status_events").insert({
          application_id: application.id,
          status: "contract_sent",
          updated_by: "company",
        });
        if (evtError) console.error("[ContractSheet] status event:", evtError);

        const { error: appError } = await supabase
          .from("applications")
          .update({
            current_status: "contract_sent",
            updated_at: new Date().toISOString(),
          })
          .eq("id", application.id);
        if (appError) console.error("[ContractSheet] application update:", appError);

        const candidateId = application.profiles?.id;
        if (candidateId) {
          await supabase.from("notifications").insert({
            actor_id: companyId,
            recipient_id: candidateId,
            type: "contract",
            title: application.jobs?.title ?? "Contrat de mission",
            entity_type: "contract",
            entity_id: application.id,
            body: "Un contrat de mission vous a été envoyé.",
            is_read: false,
          });
        }
        onContractSaved?.("contract_sent", application.id);
      } else if (status === "draft") {
        onContractSaved?.(null, application.id);
      }

      toast.success(status === "published" ? "Contrat envoyé au candidat" : "Brouillon enregistré");
      setConfirmClose(false);
      onClose();
    } catch (err) {
      console.error("[ContractSheet] handleSubmit:", err);
      toast.error("Erreur lors de l'enregistrement du contrat");
    } finally {
      setSubmitting(null);
    }
  }

  /** Fermeture demandée (croix, clic à côté, Échap) : confirmation si saisie en cours. */
  function requestClose() {
    if (submitting) return;
    if (isDirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  }

  // ─── Étapes ────────────────────────────────────────────────────────────────

  const isCddVacations = form.contract_type === "CDD Vacations";
  const isCdd = form.contract_type === "CDD" || isCddVacations;
  const isCdi = form.contract_type === "CDI";
  const hoursNum = parseFloat(form.total_hours);
  const rateNum = parseFloat(form.hourly_rate);

  const vacationsList = (
    <div className="flex flex-col gap-3">
      {form.vacations.map((vac, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: les vacations n'ont pas d'identifiant stable
        <div key={i} className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
          <div className="flex items-center justify-between">
            <span className="font-medium text-muted-foreground text-xs">Vacation {i + 1}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-destructive hover:text-destructive"
              onClick={() => removeVacation(i)}
              aria-label={`Supprimer la vacation ${i + 1}`}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <DatePicker value={vac.date} onChange={(d) => updateVacation(i, "date", d)} />
          <div className="flex items-center gap-2">
            <Input
              type="time"
              value={vac.start_time}
              onChange={(e) => updateVacation(i, "start_time", e.target.value)}
              className="flex-1"
              aria-label={`Début de la vacation ${i + 1}`}
            />
            <span className="shrink-0 text-muted-foreground text-sm">→</span>
            <Input
              type="time"
              value={vac.end_time}
              onChange={(e) => updateVacation(i, "end_time", e.target.value)}
              className="flex-1"
              aria-label={`Fin de la vacation ${i + 1}`}
            />
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" className="border-dashed" onClick={addVacation}>
        <Plus className="size-4" />
        Ajouter une vacation
      </Button>
    </div>
  );

  function renderStep1() {
    return (
      <>
        <Group title="Contrat">
          <Field label="Type de contrat" required field="contract_type" error={errors.contract_type}>
            <ChoicePills
              label="Type de contrat"
              options={CONTRACT_TYPES.map((t) => ({ value: t, label: t }))}
              value={form.contract_type}
              onChange={(type) => {
                update("contract_type", type);
                if (type === "CDD Vacations") update("schedule_known", true);
              }}
            />
          </Field>
          {form.contract_type === "CDD" && (
            <div className="flex items-start gap-2.5 bg-primary/5 px-4 py-3 text-sm">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="text-foreground/80">
                Le CDD classique est réservé aux missions d'au moins 1 mois. Pour une mission courte ou ponctuelle,
                choisissez <strong className="font-semibold text-foreground">CDD Vacations</strong>.
              </span>
            </div>
          )}
        </Group>

        {isCdd && (
          <Group title="Motif de recours">
            <div data-field="cdd_reason_code" role="radiogroup" aria-label="Motif de recours">
              {CDD_REASON_CODES.map(({ value, label }) => {
                const selected = form.cdd_reason_code === value;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: ligne de liste à choix unique
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => update("cdd_reason_code", value)}
                    className="flex w-full items-center justify-between gap-3 border-border/60 border-b px-4 py-3 text-left text-sm outline-none transition-colors last:border-0 hover:bg-muted/60 focus-visible:bg-muted/70 active:bg-muted"
                  >
                    <span className={cn(selected && "font-medium")}>{label}</span>
                    {selected && <Check className="size-4 shrink-0 text-primary" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
            {errors.cdd_reason_code && (
              <p className="px-4 py-2.5 text-destructive text-xs" role="alert">
                {errors.cdd_reason_code}
              </p>
            )}
            <Field label="Précisions" hint="Facultatif. Ex : remplacement de M. Dupont en congé maladie.">
              <Textarea
                value={form.contract_reason}
                onChange={(e) => update("contract_reason", e.target.value)}
                rows={2}
              />
            </Field>
          </Group>
        )}

        <Group title="Dates et durée">
          {!isCddVacations && (
            <Field label="Date de début" required field="start_date" error={errors.start_date}>
              <DatePicker value={form.start_date} onChange={(d) => update("start_date", d)} />
            </Field>
          )}
          {form.contract_type === "CDD" && (
            <Field label="Date de fin" required field="end_date" error={errors.end_date}>
              <DatePicker value={form.end_date} onChange={(d) => update("end_date", d)} />
            </Field>
          )}
          <Field
            label={isCdi ? "Heures mensuelles" : "Heures totales"}
            required
            field="total_hours"
            error={errors.total_hours}
          >
            <UnitInput
              unit="h"
              placeholder={isCdi ? "151,67" : "Ex : 24"}
              value={form.total_hours}
              onChange={(e) => update("total_hours", e.target.value)}
              invalid={!!errors.total_hours}
            />
            {isCdi && form.total_hours !== FULL_TIME_MONTHLY_HOURS && (
              <button
                type="button"
                onClick={() => update("total_hours", FULL_TIME_MONTHLY_HOURS)}
                className="w-fit rounded-full bg-primary/10 px-3 py-1 font-medium text-primary text-xs outline-none transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0"
              >
                Temps plein · 151,67 h (35 h/semaine)
              </button>
            )}
          </Field>
        </Group>

        {isCddVacations ? (
          <Group title="Vacations">
            <div className="p-4">{vacationsList}</div>
          </Group>
        ) : (
          <Group title="Planning">
            <ToggleRow
              label="Planning connu"
              description="Précisez les jours et horaires de travail."
              checked={form.schedule_known}
              onCheckedChange={(v) => update("schedule_known", v)}
            >
              {isCdi && (
                <div className="flex flex-col gap-1">
                  {WEEK_DAYS_LIST.map((day) => (
                    <div key={day} className="flex flex-col gap-2 py-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">{day}</span>
                        <Switch
                          checked={form.week_schedule[day].enabled}
                          onCheckedChange={(v) => updateWeekDay(day, "enabled", v)}
                          aria-label={`Travail le ${day.toLowerCase()}`}
                        />
                      </div>
                      {form.week_schedule[day].enabled && (
                        <div className="flex items-center gap-2">
                          <Input
                            type="time"
                            value={form.week_schedule[day].start}
                            onChange={(e) => updateWeekDay(day, "start", e.target.value)}
                            className="flex-1"
                            aria-label={`Début le ${day.toLowerCase()}`}
                          />
                          <span className="shrink-0 text-muted-foreground text-sm">→</span>
                          <Input
                            type="time"
                            value={form.week_schedule[day].end}
                            onChange={(e) => updateWeekDay(day, "end", e.target.value)}
                            className="flex-1"
                            aria-label={`Fin le ${day.toLowerCase()}`}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {form.contract_type === "CDD" && vacationsList}
            </ToggleRow>
          </Group>
        )}
      </>
    );
  }

  function renderStep2() {
    const resetLocation = (value) => {
      update("work_location_type", value);
      update("work_location", "");
      update("work_locations", [""]);
      setSingleAddressQuery("");
      setSingleAddressResults([]);
      setMultiAddressQueries([""]);
      setMultiAddressResults([[]]);
      setZoneQuery("");
      setZoneResults([]);
    };

    return (
      <>
        <Group title="Poste">
          <Field label="Intitulé du poste" required field="job_title" error={errors.job_title}>
            <Input
              placeholder="Ex : Agent de sécurité SSIAP 1"
              value={form.job_title}
              onChange={(e) => update("job_title", e.target.value)}
              aria-invalid={!!errors.job_title || undefined}
            />
          </Field>
          <Field
            label="Description des missions"
            required
            field="job_description"
            error={errors.job_description}
            hint="Missions et responsabilités confiées au salarié."
          >
            <Textarea
              placeholder="Détaillez les missions et responsabilités du poste…"
              value={form.job_description}
              onChange={(e) => update("job_description", e.target.value)}
              rows={6}
              aria-invalid={!!errors.job_description || undefined}
            />
          </Field>
        </Group>

        <Group title="Lieu de travail">
          <Field label="Nom du lieu" hint="Facultatif. Ex : Centre commercial Qwartz.">
            <Input value={form.work_location_name} onChange={(e) => update("work_location_name", e.target.value)} />
          </Field>
          <Field label="Adresse" required field="work_location" error={errors.work_location}>
            <ChoicePills
              label="Type de lieu"
              options={LOCATION_TYPES}
              value={form.work_location_type}
              onChange={resetLocation}
            />

            {form.work_location_type === "single" && (
              <div className="flex flex-col gap-1.5">
                <Input
                  placeholder="Rechercher une adresse…"
                  value={singleAddressQuery}
                  aria-invalid={!!errors.work_location || undefined}
                  onChange={(e) => {
                    setSingleAddressQuery(e.target.value);
                    update("work_location", e.target.value);
                    searchAddress("single", e.target.value, setSingleAddressResults);
                  }}
                />
                <Suggestions
                  items={singleAddressResults}
                  onPick={(r) => {
                    update("work_location", r.label);
                    setSingleAddressQuery(r.label);
                    setSingleAddressResults([]);
                  }}
                />
                {form.work_location && singleAddressResults.length === 0 && singleAddressQuery && (
                  <p className="flex items-center gap-1.5 text-muted-foreground text-xs">
                    <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    {form.work_location}
                  </p>
                )}
              </div>
            )}

            {form.work_location_type === "multiple" && (
              <div className="flex flex-col gap-2">
                {form.work_locations.map((_addr, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: les adresses n'ont pas d'identifiant stable
                  <div key={i} className="flex flex-col gap-1.5">
                    <div className="flex gap-2">
                      <Input
                        placeholder={`Adresse ${i + 1}…`}
                        value={multiAddressQueries[i] ?? ""}
                        aria-invalid={!!errors.work_location || undefined}
                        onChange={(e) => {
                          const uq = [...multiAddressQueries];
                          uq[i] = e.target.value;
                          setMultiAddressQueries(uq);
                          const ul = [...form.work_locations];
                          ul[i] = e.target.value;
                          update("work_locations", ul);
                          clearError("work_location");
                          searchAddress(`multi-${i}`, e.target.value, (results) =>
                            setMultiAddressResults((prev) => {
                              const ur = [...prev];
                              ur[i] = results;
                              return ur;
                            }),
                          );
                        }}
                        className="flex-1"
                      />
                      {form.work_locations.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="shrink-0 text-destructive hover:text-destructive"
                          aria-label={`Supprimer l'adresse ${i + 1}`}
                          onClick={() => {
                            update(
                              "work_locations",
                              form.work_locations.filter((_, idx) => idx !== i),
                            );
                            setMultiAddressQueries(multiAddressQueries.filter((_, idx) => idx !== i));
                            setMultiAddressResults(multiAddressResults.filter((_, idx) => idx !== i));
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                    <Suggestions
                      items={multiAddressResults[i] || []}
                      onPick={(r) => {
                        const ul = [...form.work_locations];
                        ul[i] = r.label;
                        update("work_locations", ul);
                        const uq = [...multiAddressQueries];
                        uq[i] = r.label;
                        setMultiAddressQueries(uq);
                        const ur = [...multiAddressResults];
                        ur[i] = [];
                        setMultiAddressResults(ur);
                      }}
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  className="border-dashed"
                  onClick={() => {
                    update("work_locations", [...form.work_locations, ""]);
                    setMultiAddressQueries([...multiAddressQueries, ""]);
                    setMultiAddressResults([...multiAddressResults, []]);
                  }}
                >
                  <Plus className="size-4" />
                  Ajouter une adresse
                </Button>
              </div>
            )}

            {form.work_location_type === "zone" && (
              <div className="flex flex-col gap-1.5">
                <Input
                  placeholder="Rechercher un département ou une région…"
                  value={zoneQuery}
                  aria-invalid={!!errors.work_location || undefined}
                  onChange={(e) => {
                    setZoneQuery(e.target.value);
                    update("work_location", e.target.value);
                    searchZone(e.target.value);
                  }}
                />
                <Suggestions
                  items={zoneResults}
                  onPick={(r) => {
                    update("work_location", r.label);
                    setZoneQuery(r.label);
                    setZoneResults([]);
                  }}
                  renderItem={(r) => (
                    <>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-semibold text-[10px]",
                          r.type === "reg" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {r.type === "reg" ? "RÉG" : "DÉP"}
                      </span>
                      {r.label}
                    </>
                  )}
                />
              </div>
            )}
          </Field>
        </Group>
      </>
    );
  }

  function renderStep3() {
    // Estimation brute : par mois en CDI, pour la mission sinon
    const estimate =
      rateNum > 0 && hoursNum > 0
        ? isCdi
          ? `≈ ${euros.format(rateNum * hoursNum)} brut par mois (${hoursFmt.format(hoursNum)} h)`
          : `≈ ${euros.format(rateNum * hoursNum)} brut pour la mission (${hoursFmt.format(hoursNum)} h)`
        : null;

    return (
      <>
        <Group
          title="Salaire"
          footer={estimate ? undefined : "Le total s'affiche dès que le taux et les heures sont saisis."}
        >
          <Field label="Taux horaire brut" required field="hourly_rate" error={errors.hourly_rate}>
            <UnitInput
              unit="€/h"
              placeholder="12,50"
              value={form.hourly_rate}
              onChange={(e) => update("hourly_rate", e.target.value)}
              invalid={!!errors.hourly_rate}
            />
            {estimate && <p className="font-medium text-primary text-sm tabular-nums">{estimate}</p>}
          </Field>
          <Field label="Heures supplémentaires" hint="Facultatif.">
            <UnitInput
              unit="€/h"
              placeholder="15,63"
              value={form.overtime_rate}
              onChange={(e) => update("overtime_rate", e.target.value)}
            />
          </Field>
        </Group>

        <Group title="Indemnités">
          <div className="grid grid-cols-1 sm:grid-cols-2 sm:[&>*+*]:border-border/60 sm:[&>*+*]:border-l">
            <Field label="Panier repas">
              <UnitInput
                unit="€/j"
                placeholder="6,50"
                value={form.meal_bonus}
                onChange={(e) => update("meal_bonus", e.target.value)}
              />
            </Field>
            <Field label="Transport" className="border-border/60 border-t sm:border-t-0">
              <UnitInput
                unit="€/j"
                placeholder="2,00"
                value={form.transport_bonus}
                onChange={(e) => update("transport_bonus", e.target.value)}
              />
            </Field>
          </div>
        </Group>

        <Group title="Majorations">
          <ToggleRow label="Travail de nuit" checked={form.is_night} onCheckedChange={(v) => update("is_night", v)}>
            <UnitInput
              unit="€/h"
              placeholder="Majoration, ex : 2,00"
              value={form.night_bonus}
              onChange={(e) => update("night_bonus", e.target.value)}
              aria-label="Majoration de nuit"
            />
          </ToggleRow>
          <ToggleRow
            label="Travail le dimanche"
            checked={form.is_sunday}
            onCheckedChange={(v) => update("is_sunday", v)}
          >
            <UnitInput
              unit="€/h"
              placeholder="Majoration, ex : 2,00"
              value={form.sunday_bonus}
              onChange={(e) => update("sunday_bonus", e.target.value)}
              aria-label="Majoration du dimanche"
            />
          </ToggleRow>
          <ToggleRow label="Jours fériés" checked={form.is_holiday} onCheckedChange={(v) => update("is_holiday", v)}>
            <UnitInput
              unit="€/h"
              placeholder="Majoration, ex : 2,00"
              value={form.holiday_bonus}
              onChange={(e) => update("holiday_bonus", e.target.value)}
              aria-label="Majoration des jours fériés"
            />
          </ToggleRow>
        </Group>
      </>
    );
  }

  function renderStep4() {
    return (
      <>
        <Group title="Équipement">
          <ToggleRow
            label="Équipement fourni"
            checked={form.equipment_provided}
            onCheckedChange={(v) => update("equipment_provided", v)}
          >
            <Textarea
              placeholder="Ex : tenue de travail, badge, équipements de protection…"
              value={form.equipment_details}
              onChange={(e) => update("equipment_details", e.target.value)}
              rows={3}
              aria-label="Détails de l'équipement"
            />
          </ToggleRow>
        </Group>

        <Group title="Conditions">
          <Field label="Période d'essai" hint="Facultatif. Ex : 1 mois renouvelable une fois.">
            <Input value={form.trial_period} onChange={(e) => update("trial_period", e.target.value)} />
          </Field>
          <Field label="Clauses particulières" hint="Facultatif. Toute clause spécifique à ce contrat.">
            <Textarea value={form.custom_clauses} onChange={(e) => update("custom_clauses", e.target.value)} rows={5} />
          </Field>
        </Group>
      </>
    );
  }

  function renderStep5() {
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");

    const SummaryRow = ({ label, value }) => (
      <div className="flex justify-between gap-4 px-4 py-2.5 text-sm">
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className="whitespace-pre-line text-right font-medium">{value || "—"}</span>
      </div>
    );

    const SummaryGroup = ({ title, target, children }) => (
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.06em]">{title}</h3>
          <button
            type="button"
            onClick={() => goTo(target)}
            className="rounded-sm font-medium text-primary text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70"
          >
            Modifier
          </button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>*+*]:border-border/60 [&>*+*]:border-t">
          {children}
        </div>
      </section>
    );

    const fmtRate = (v, unit) => (v ? `${String(v).replace(".", ",")} ${unit}` : null);

    return (
      <>
        <SummaryGroup title="Contrat" target={1}>
          <SummaryRow label="Type" value={form.contract_type} />
          {form.cdd_reason_code && (
            <SummaryRow
              label="Motif"
              value={CDD_REASON_CODES.find((r) => r.value === form.cdd_reason_code)?.label ?? form.cdd_reason_code}
            />
          )}
          {form.contract_reason && <SummaryRow label="Précisions" value={form.contract_reason} />}
          {!isCddVacations && <SummaryRow label="Début" value={fmtDate(form.start_date)} />}
          {form.contract_type === "CDD" && <SummaryRow label="Fin" value={fmtDate(form.end_date)} />}
          <SummaryRow
            label={isCdi ? "Heures mensuelles" : "Heures"}
            value={hoursNum > 0 ? `${hoursFmt.format(hoursNum)} h` : null}
          />
          {isCddVacations && form.vacations.length > 0 && (
            <SummaryRow
              label="Vacations"
              value={`${form.vacations.length} vacation${form.vacations.length > 1 ? "s" : ""}`}
            />
          )}
        </SummaryGroup>

        <SummaryGroup title="Poste & lieu" target={2}>
          <SummaryRow label="Intitulé" value={form.job_title} />
          {form.work_location_name && <SummaryRow label="Lieu" value={form.work_location_name} />}
          <SummaryRow
            label="Adresse"
            value={
              form.work_location_type === "multiple"
                ? form.work_locations.filter(Boolean).join("\n")
                : form.work_location
            }
          />
        </SummaryGroup>

        <SummaryGroup title="Rémunération" target={3}>
          <SummaryRow label="Taux horaire" value={fmtRate(form.hourly_rate, "€/h")} />
          {rateNum > 0 && hoursNum > 0 && (
            <SummaryRow
              label={isCdi ? "Estimation mensuelle" : "Estimation mission"}
              value={`≈ ${euros.format(rateNum * hoursNum)} brut`}
            />
          )}
          {form.overtime_rate && <SummaryRow label="Heures sup." value={fmtRate(form.overtime_rate, "€/h")} />}
          {form.meal_bonus && <SummaryRow label="Panier repas" value={fmtRate(form.meal_bonus, "€/j")} />}
          {form.transport_bonus && <SummaryRow label="Transport" value={fmtRate(form.transport_bonus, "€/j")} />}
          {form.is_night && <SummaryRow label="Nuit" value={fmtRate(form.night_bonus, "€/h") ?? "Oui"} />}
          {form.is_sunday && <SummaryRow label="Dimanche" value={fmtRate(form.sunday_bonus, "€/h") ?? "Oui"} />}
          {form.is_holiday && <SummaryRow label="Jours fériés" value={fmtRate(form.holiday_bonus, "€/h") ?? "Oui"} />}
        </SummaryGroup>

        <SummaryGroup title="Clauses" target={4}>
          <SummaryRow label="Équipement" value={form.equipment_provided ? form.equipment_details || "Fourni" : "Non"} />
          <SummaryRow label="Période d'essai" value={form.trial_period} />
          {form.custom_clauses && <SummaryRow label="Clauses" value={form.custom_clauses} />}
        </SummaryGroup>

        {existingContractStatus !== "published" && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-muted/60 px-4 py-3 text-sm">
            <Send className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">
              À l'envoi, le candidat est prévenu et la candidature passe à{" "}
              <strong className="font-medium text-foreground">Contrat envoyé</strong>. Il pourra ensuite le signer
              depuis l'application.
            </span>
          </div>
        )}
      </>
    );
  }

  const candidate = application?.profiles;
  const candidateName = `${candidate?.firstname ?? ""} ${candidate?.lastname ?? ""}`.trim() || "Candidat";
  const initials =
    `${candidate?.firstname?.[0] ?? ""}${candidate?.lastname?.[0] ?? ""}`.toUpperCase() || candidateName[0];
  const isLastStep = step === CONTRACT_STEPS.length;
  const canSaveDraft = existingContractStatus !== "published";

  return (
    <MotionConfig reducedMotion="user">
      <Sheet open={open} onOpenChange={(v) => !v && requestClose()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
          <SheetHeader className="shrink-0 gap-4 border-border/60 border-b px-6 pt-5 pb-4">
            <div className="flex items-center gap-3 pr-8">
              <Avatar className="size-10 border">
                <AvatarImage src={candidate?.avatar_url} alt="" />
                <AvatarFallback className="text-sm">{initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <SheetTitle className="font-semibold text-[1.0625rem] tracking-[-0.01em]">
                  {existingContractId ? "Modifier le contrat" : "Générer un contrat"}
                </SheetTitle>
                <SheetDescription className="truncate text-sm">
                  {candidateName}
                  {application?.jobs?.title ? ` · ${application.jobs.title}` : ""}
                </SheetDescription>
              </div>
            </div>
            <Stepper step={step} onGoTo={goTo} />
          </SheetHeader>

          <div ref={contentRef} className="relative flex-1 overflow-y-auto overflow-x-hidden">
            <AnimatePresence initial={false} mode="popLayout" custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                variants={STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={SPRING}
                className="flex flex-col gap-6 p-6"
              >
                <h2 className="sr-only">{CONTRACT_STEPS[step - 1]}</h2>
                {step === 1 && renderStep1()}
                {step === 2 && renderStep2()}
                {step === 3 && renderStep3()}
                {step === 4 && renderStep4()}
                {step === 5 && renderStep5()}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-border/60 border-t bg-background px-6 py-4">
            <Button variant="ghost" onClick={step === 1 ? requestClose : () => goTo(step - 1)} disabled={!!submitting}>
              {step > 1 && <ChevronLeft className="size-4" />}
              {step === 1 ? "Annuler" : "Précédent"}
            </Button>

            {!isLastStep ? (
              <Button onClick={() => goTo(step + 1)}>
                Continuer
                <ChevronRight className="size-4" />
              </Button>
            ) : (
              <div className="flex gap-2">
                {canSaveDraft && (
                  <Button variant="outline" onClick={() => handleSubmit("draft")} disabled={!!submitting}>
                    {submitting === "draft" && <Spinner />}
                    {submitting === "draft" ? "Enregistrement…" : "Enregistrer le brouillon"}
                  </Button>
                )}
                <Button onClick={() => handleSubmit("published")} disabled={!!submitting}>
                  {submitting === "published" ? <Spinner /> : <Send className="size-4" />}
                  {submitting === "published"
                    ? "Envoi…"
                    : existingContractStatus === "published"
                      ? "Mettre à jour le contrat"
                      : "Envoyer au candidat"}
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quitter sans enregistrer ?</AlertDialogTitle>
            <AlertDialogDescription>
              {canSaveDraft
                ? "Les informations saisies pour ce contrat seront perdues. Vous pouvez les garder en brouillon et reprendre plus tard."
                : "Les modifications apportées à ce contrat seront perdues."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la saisie</AlertDialogCancel>
            <AlertDialogAction
              variant={canSaveDraft ? "outline" : "destructive"}
              onClick={() => {
                setConfirmClose(false);
                onClose();
              }}
            >
              Quitter sans enregistrer
            </AlertDialogAction>
            {canSaveDraft && (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleSubmit("draft");
                }}
                disabled={!!submitting}
              >
                {submitting === "draft" && <Spinner />}
                Enregistrer le brouillon
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MotionConfig>
  );
}
