"use client";

import { useEffect, useRef, useState } from "react";

import { BookOpen, Check, ChevronLeft, ChevronRight, Info, Loader2, Pencil, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { toast } from "sonner";

import { Segmented, ToggleChip } from "@/app/(main)/dashboard/_components/space-ui";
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
import { capitalizeFirst, capitalizeSentences, formatInput } from "@/lib/text-case";
import {
  currentUserId,
  FUNDING_OPTIONS,
  fetchCategories,
  formatPrice,
  LOCATION_TYPES,
  locationLabel,
  parseHours,
  parsePriceCents,
  TRAINING_FAMILIES,
  toastError,
  trainerRequirements,
} from "@/lib/training/catalog";
import { fetchMyCenter } from "@/lib/training/center";
import { documentLabel } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import { AddressField, addressColumns, addressFromRow, addressLabel } from "../../_components/address-field";

/*
 * Création (enregistrée en brouillon) ou modification d'une formation, dans une
 * grande modale en étapes, comme l'offre d'emploi et le contrat : étapes et
 * aperçu à gauche sur ordinateur, plein écran sur mobile. Les sessions se gèrent
 * ensuite sur la fiche de la formation. Règles (limites d'abonnement,
 * publication) appliquées en base, inchangées.
 */

const STEPS = [
  { title: "La formation", short: "Formation", hint: "Catégorie et intitulé" },
  { title: "Contenu", short: "Contenu", hint: "Programme et prérequis" },
  { title: "Durée et tarif", short: "Durée et tarif", hint: "Heures, prix et financements" },
  { title: "Lieu", short: "Lieu", hint: "Sur place, à distance ou mixte" },
  { title: "Récapitulatif", short: "Récapitulatif", hint: "Relisez la formation avant de l'enregistrer" },
];
const RECAP = STEPS.length;

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };
const STEP_VARIANTS = {
  enter: (dir) => ({ x: dir * 32, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir * -32, opacity: 0 }),
};

const decimalInput = (n) => (n == null ? "" : String(n).replace(".", ","));
const hoursText = (h) => `${String(h).replace(".", ",")} h`;

/** Erreurs d'une étape, par champ (vide si l'étape est valide). */
function stepErrors(n, form, address) {
  const e = {};
  if (n === 1) {
    if (!form.category_code) e.category_code = "Choisissez une catégorie de formation.";
    if (!form.title.trim()) e.title = "Indiquez un intitulé.";
  }
  if (n === 3) {
    if (Number.isNaN(parseHours(form.hours))) e.hours = "Durée invalide (en heures, ex. : 35 ou 10,5).";
    if (Number.isNaN(parsePriceCents(form.price))) e.price = "Prix invalide (ex. : 1 250).";
  }
  if (n === 4 && form.location_type !== "remote" && !address) e.address = "Choisissez une adresse dans la liste.";
  return e;
}

// ─── Briques ──────────────────────────────────────────────────────────────────

function Group({ title, description, children }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 sm:p-5">
      {(title || description) && (
        <header className="flex flex-col gap-0.5">
          {title && <h3 className="font-semibold text-[0.9375rem] tracking-[-0.01em]">{title}</h3>}
          {description && <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

function Field({ label, htmlFor, required, optional, hint, error, field, children }) {
  return (
    <div data-field={field} className="flex min-w-0 flex-col gap-1.5">
      {label && (
        <Label htmlFor={htmlFor} className="font-medium text-sm">
          {label}
          {required && <span className="text-muted-foreground"> *</span>}
          {optional && <span className="ml-1 font-normal text-muted-foreground text-xs">facultatif</span>}
        </Label>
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

function StepRail({ step, isDone, onGoTo }) {
  return (
    <nav aria-label="Étapes de la formation">
      <ol className="flex flex-col gap-1">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const current = n === step;
          const done = isDone(n);
          return (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => onGoTo(n)}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0",
                  current ? "text-foreground" : "text-muted-foreground hover:bg-background/70 hover:text-foreground",
                )}
              >
                {current && (
                  <motion.span
                    layoutId="training-step"
                    transition={SPRING}
                    className="absolute inset-0 rounded-xl bg-background shadow-sm ring-1 ring-black/5 dark:bg-accent dark:ring-white/10"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    "relative grid size-6 shrink-0 place-items-center rounded-full font-semibold text-xs tabular-nums",
                    current
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-primary/15 text-primary"
                        : "bg-foreground/5",
                  )}
                  aria-hidden="true"
                >
                  {done ? <Check className="size-3.5" strokeWidth={3} /> : n}
                </span>
                <span className="relative min-w-0">
                  <span className="block truncate font-medium text-sm">{s.short}</span>
                  <span className="block truncate text-xs opacity-80">{s.hint}</span>
                </span>
                {done && <span className="sr-only"> (complétée)</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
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

function RecapRow({ label, children }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words text-sm">
        {children || <span className="text-muted-foreground">Non renseigné</span>}
      </dd>
    </div>
  );
}

// ─── Formulaire ───────────────────────────────────────────────────────────────

function TrainingForm({ trainingId, onCancel, onSaved, onDirtyChange, onBusyChange, onLoadError }) {
  const isEdit = !!trainingId;
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(null);
  const [address, setAddress] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(isEdit ? RECAP : 1);
  const [direction, setDirection] = useState(1);
  const contentRef = useRef(null);
  const snapshot = useRef(null);
  const loadError = useRef(onLoadError);
  loadError.current = onLoadError;

  useEffect(() => {
    let alive = true;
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
        if (!alive) return;
        const next = {
          category_code: isEdit ? row.category_code : "",
          title: isEdit ? row.title : "",
          description: (isEdit && row.description) || "",
          prerequisites: (isEdit && row.prerequisites) || "",
          hours: isEdit ? decimalInput(row.duration_hours) : "",
          price: isEdit ? decimalInput(row.price_cents == null ? null : row.price_cents / 100) : "",
          funding: (isEdit && row.funding_options) || [],
          location_type: (isEdit && row.location_type) || "onsite",
        };
        // Nouvelle formation : adresse du centre proposée par défaut
        const addr = addressFromRow(row);
        snapshot.current = JSON.stringify({ next, addr });
        setCategories(cats);
        setForm(next);
        setAddress(addr);
      } catch (e) {
        console.error("Chargement de la formation :", e);
        toast.error("Impossible de charger la formation.");
        loadError.current?.();
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [isEdit, trainingId]);

  const dirty = !!form && snapshot.current !== JSON.stringify({ next: form, addr: address });
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  useEffect(() => onBusyChange?.(submitting), [submitting, onBusyChange]);

  if (!form) {
    return (
      <div className="grid h-full place-items-center" role="status">
        <DialogTitle className="sr-only">{isEdit ? "Modifier la formation" : "Nouvelle formation"}</DialogTitle>
        <DialogDescription className="sr-only">Chargement…</DialogDescription>
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  const category = categories.find((c) => c.code === form.category_code);
  const requirements = trainerRequirements(category);
  const needsAddress = form.location_type !== "remote";
  const hours = parseHours(form.hours);
  const priceCents = parsePriceCents(form.price);

  const clearError = (key) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
  const setValue = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearError(key);
  };
  const set = (key) => (e) => setValue(key, e.target.value);

  function selectCategory(code) {
    const next = categories.find((c) => c.code === code);
    // Intitulé proposé tant qu'il est vide ou encore celui de la catégorie précédente
    setForm((f) => ({
      ...f,
      category_code: code,
      title: !f.title.trim() || f.title === category?.label ? (next?.label ?? f.title) : f.title,
    }));
    clearError("category_code");
    clearError("title");
  }

  function toggleFunding(code, checked) {
    setForm((f) => ({ ...f, funding: checked ? [...f.funding, code] : f.funding.filter((c) => c !== code) }));
  }

  // ── Navigation ──────────────────────────────────────────────────────────────

  function show(target) {
    setErrors({});
    setDirection(target > step ? 1 : -1);
    setStep(target);
    setMaxStep((m) => Math.max(m, target));
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }

  /** Affiche les erreurs d'une étape et amène le premier champ concerné à l'écran. */
  function showErrors(n, errs) {
    if (n !== step) {
      setDirection(n > step ? 1 : -1);
      setStep(n);
    }
    setErrors(errs);
    requestAnimationFrame(() => {
      const first = contentRef.current?.querySelector(`[data-field="${Object.keys(errs)[0]}"]`);
      first?.scrollIntoView({ block: "center" });
      first?.querySelector("input, textarea, button")?.focus({ preventScroll: true });
    });
  }

  /** En avançant, chaque étape traversée doit être valide. */
  function checkUpTo(target) {
    for (let n = 1; n < target; n++) {
      const errs = stepErrors(n, form, address);
      if (Object.keys(errs).length) {
        showErrors(n, errs);
        return false;
      }
    }
    return true;
  }

  function goTo(target) {
    if (target === step || target < 1 || target > RECAP) return;
    if (target < step || checkUpTo(target)) show(target);
  }

  const isDone = (n) => n !== step && n <= maxStep && Object.keys(stepErrors(n, form, address)).length === 0;

  // ── Enregistrement (règles inchangées) ──────────────────────────────────────

  async function save() {
    if (!checkUpTo(RECAP)) return;
    setSubmitting(true);
    const payload = {
      category_code: form.category_code,
      title: capitalizeFirst(form.title.trim()),
      description: capitalizeSentences(form.description.trim()) || null,
      prerequisites: capitalizeSentences(form.prerequisites.trim()) || null,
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
    setSubmitting(false);
    if (error) return toastError(error, "L'enregistrement a échoué.");
    toast.success(isEdit ? "Formation mise à jour." : "Brouillon créé", {
      description: isEdit ? undefined : "Ajoutez une session pour pouvoir publier.",
    });
    onSaved?.(data.id, !isEdit);
  }

  // ── Rendu ───────────────────────────────────────────────────────────────────

  const current = STEPS[step - 1];
  const title = isEdit ? "Modifier la formation" : "Nouvelle formation";
  const fundingLabels = FUNDING_OPTIONS.filter((f) => form.funding.includes(f.code)).map((f) => f.label);
  const place = needsAddress && address ? addressLabel(address) : null;
  const preview = [
    ["Catégorie", category?.label],
    ["Durée", hours > 0 ? hoursText(hours) : null],
    ["Prix", priceCents != null && !Number.isNaN(priceCents) ? formatPrice(priceCents) : null],
    ["Lieu", locationLabel(form.location_type)],
  ].filter(([, v]) => v);

  return (
    <MotionConfig reducedMotion="user">
      <form
        className="flex h-full min-h-0 flex-col md:flex-row"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          // Entrée dans un champ : étape suivante ; enregistrement depuis le récapitulatif
          if (step < RECAP) goTo(step + 1);
          else save();
        }}
      >
        {/* ── Étapes et aperçu (ordinateur) ─────────────────────────────── */}
        <aside className="hidden w-64 shrink-0 flex-col gap-6 overflow-y-auto border-border/60 border-r bg-muted/40 p-5 md:flex lg:w-72">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <BookOpen className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-[0.9375rem] tracking-[-0.01em]">{title}</p>
              <p className="truncate text-muted-foreground text-xs">{form.title.trim() || "Formation sans intitulé"}</p>
            </div>
          </div>
          <StepRail step={step} isDone={isDone} onGoTo={goTo} />
          {preview.length > 1 && (
            <section aria-label="Aperçu de la formation" className="mt-auto flex flex-col gap-2">
              <h3 className="px-1 font-semibold text-muted-foreground text-xs uppercase tracking-[0.06em]">Aperçu</h3>
              <dl className="flex flex-col gap-1.5 rounded-2xl border border-border/60 bg-background/70 p-3.5 text-xs">
                {preview.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">{label}</dt>
                    <dd className="truncate text-right font-medium">{value}</dd>
                  </div>
                ))}
                {fundingLabels.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 border-border/60 border-t pt-2">
                    {FUNDING_OPTIONS.filter((f) => form.funding.includes(f.code)).map((f) => (
                      <span key={f.code} className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                        {f.badge}
                      </span>
                    ))}
                  </div>
                )}
              </dl>
            </section>
          )}
          {!isEdit && (
            <p className={cn("text-muted-foreground text-xs leading-relaxed", preview.length <= 1 && "mt-auto")}>
              La formation est enregistrée en brouillon : vous la publierez après avoir ajouté une session.
            </p>
          )}
        </aside>

        {/* ── Étape en cours ──────────────────────────────────────────────── */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 flex-col gap-3 border-border/60 border-b px-5 pt-5 pb-4 sm:px-8 sm:pt-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium text-[0.8125rem] text-muted-foreground">
                  {step === RECAP ? "Dernière vérification" : `Étape ${step} sur ${RECAP - 1}`}
                  <span className="md:hidden"> · {title}</span>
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
                disabled={submitting}
                aria-label="Fermer"
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </div>
            <div
              role="progressbar"
              aria-label="Progression"
              aria-valuemin={1}
              aria-valuemax={RECAP - 1}
              aria-valuenow={Math.min(step, RECAP - 1)}
              className="flex gap-1.5"
            >
              {STEPS.slice(0, RECAP - 1).map((s, i) => (
                <span key={s.title} className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10">
                  <motion.span
                    className="block h-full origin-left rounded-full bg-primary"
                    initial={false}
                    animate={{ scaleX: i < step ? 1 : 0 }}
                    transition={SPRING}
                  />
                </span>
              ))}
            </div>
          </header>

          <div
            ref={contentRef}
            className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
          >
            <AnimatePresence initial={false} mode="popLayout" custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                variants={STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={SPRING}
                className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-5 py-6 sm:px-8"
              >
                {step === 1 && (
                  <>
                    <Group description="La catégorie détermine les documents exigés des formateurs.">
                      <Field
                        label="Catégorie"
                        htmlFor="training-category"
                        required
                        field="category_code"
                        error={errors.category_code}
                      >
                        <Select value={form.category_code} onValueChange={selectCategory}>
                          <SelectTrigger
                            id="training-category"
                            className="h-10 w-full"
                            aria-invalid={!!errors.category_code || undefined}
                          >
                            <SelectValue placeholder="Choisir une catégorie" />
                          </SelectTrigger>
                          <SelectContent className="max-h-80">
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
                      </Field>
                      <Field
                        label="Intitulé"
                        htmlFor="training-title"
                        required
                        field="title"
                        error={errors.title}
                        hint={category ? "Proposé d'après la catégorie, modifiable." : undefined}
                      >
                        <Input
                          id="training-title"
                          className="h-10"
                          autoCapitalize="sentences"
                          aria-invalid={!!errors.title || undefined}
                          value={form.title}
                          onChange={(e) => formatInput(e, capitalizeFirst, (v) => setValue("title", v))}
                        />
                      </Field>
                    </Group>
                    {category && (
                      <div className="flex gap-3 rounded-2xl bg-muted/60 p-4 text-sm">
                        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <div>
                          <p className="font-medium">Documents exigés des formateurs assignés</p>
                          <p className="text-muted-foreground">
                            {["Pièce d'identité", ...requirements.map(documentLabel)].join(" · ")}
                          </p>
                          <p className="mt-1 text-muted-foreground text-xs">
                            Assigner un formateur est facultatif. S&apos;il y en a, chacun doit être vérifié pour cette
                            catégorie pour que la formation soit visible.
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {step === 2 && (
                  <Group>
                    <Field
                      label="Description"
                      htmlFor="training-description"
                      optional
                      hint="Programme, objectifs, compétences acquises : c'est ce que lisent les candidats."
                    >
                      <Textarea
                        id="training-description"
                        rows={8}
                        autoCapitalize="sentences"
                        value={form.description}
                        onChange={(e) => formatInput(e, capitalizeSentences, (v) => setValue("description", v))}
                      />
                    </Field>
                    <Field
                      label="Prérequis"
                      htmlFor="training-prerequisites"
                      optional
                      hint="Ex. : être majeur, carte professionnelle, niveau de français."
                    >
                      <Textarea
                        id="training-prerequisites"
                        rows={3}
                        autoCapitalize="sentences"
                        value={form.prerequisites}
                        onChange={(e) => formatInput(e, capitalizeSentences, (v) => setValue("prerequisites", v))}
                      />
                    </Field>
                  </Group>
                )}

                {step === 3 && (
                  <>
                    <Group description="Le candidat règle directement auprès de votre centre.">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                          label="Durée (heures)"
                          htmlFor="training-hours"
                          optional
                          field="hours"
                          error={errors.hours}
                        >
                          <Input
                            id="training-hours"
                            className="h-10"
                            inputMode="decimal"
                            placeholder="35"
                            aria-invalid={!!errors.hours || undefined}
                            value={form.hours}
                            onChange={set("hours")}
                          />
                        </Field>
                        <Field
                          label="Prix indicatif (€)"
                          htmlFor="training-price"
                          optional
                          field="price"
                          error={errors.price}
                        >
                          <Input
                            id="training-price"
                            className="h-10"
                            inputMode="decimal"
                            placeholder="1 250"
                            aria-invalid={!!errors.price || undefined}
                            value={form.price}
                            onChange={set("price")}
                          />
                        </Field>
                      </div>
                    </Group>
                    <Group
                      title="Financements acceptés"
                      description="À titre informatif, affiché sur la fiche publique."
                    >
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
                    </Group>
                  </>
                )}

                {step === 4 && (
                  <Group>
                    <Segmented
                      label="Type de lieu"
                      value={form.location_type}
                      onChange={(key) => {
                        setForm((f) => ({ ...f, location_type: key }));
                        clearError("address");
                      }}
                      options={LOCATION_TYPES.map((l) => ({ key: l.key, label: l.label }))}
                    />
                    {needsAddress ? (
                      <div data-field="address" className="flex flex-col gap-1.5">
                        <AddressField
                          value={address}
                          onChange={(a) => {
                            setAddress(a);
                            clearError("address");
                          }}
                        />
                        {errors.address && (
                          <p className="text-destructive text-xs" role="alert">
                            {errors.address}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="rounded-xl bg-muted/60 px-3.5 py-2.5 text-muted-foreground text-sm">
                        Formation entièrement à distance : aucune adresse n&apos;est affichée.
                      </p>
                    )}
                  </Group>
                )}

                {step === RECAP && (
                  <>
                    <RecapSection step={1} onEdit={show}>
                      <RecapRow label="Catégorie">{category?.label}</RecapRow>
                      <RecapRow label="Intitulé">{form.title.trim()}</RecapRow>
                    </RecapSection>
                    <RecapSection step={2} onEdit={show}>
                      <RecapRow label="Description">
                        {form.description.trim() && <p className="line-clamp-5">{form.description.trim()}</p>}
                      </RecapRow>
                      <RecapRow label="Prérequis">{form.prerequisites.trim()}</RecapRow>
                    </RecapSection>
                    <RecapSection step={3} onEdit={show}>
                      <RecapRow label="Durée">{hours > 0 ? hoursText(hours) : null}</RecapRow>
                      <RecapRow label="Prix indicatif">{priceCents != null ? formatPrice(priceCents) : null}</RecapRow>
                      <RecapRow label="Financements">{fundingLabels.join(" · ")}</RecapRow>
                    </RecapSection>
                    <RecapSection step={4} onEdit={show}>
                      <RecapRow label="Type de lieu">{locationLabel(form.location_type)}</RecapRow>
                      {needsAddress && <RecapRow label="Adresse">{place}</RecapRow>}
                    </RecapSection>
                    {!isEdit && (
                      <p className="px-1 text-muted-foreground text-xs leading-relaxed">
                        La formation est enregistrée en brouillon. Vous ajouterez ensuite une session, puis vous la
                        publierez depuis sa fiche.
                      </p>
                    )}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <footer className="flex shrink-0 items-center gap-2 border-border/60 border-t bg-background/80 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-8">
            <Button
              type="button"
              variant="ghost"
              className="rounded-full"
              onClick={step === 1 ? onCancel : () => goTo(step - 1)}
              disabled={submitting}
            >
              {step > 1 && <ChevronLeft className="size-4" aria-hidden="true" />}
              {step === 1 ? "Annuler" : "Précédent"}
            </Button>
            <div className="ml-auto flex items-center gap-2">
              {isEdit && step < RECAP && (
                <Button
                  type="button"
                  variant="outline"
                  className="hidden rounded-full sm:inline-flex"
                  onClick={save}
                  disabled={submitting}
                >
                  {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  Enregistrer
                </Button>
              )}
              {step < RECAP ? (
                <Button type="submit" className="rounded-full">
                  {step === RECAP - 1 ? "Vérifier" : "Continuer"}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button type="submit" className="rounded-full" disabled={submitting}>
                  {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  {isEdit ? "Enregistrer les modifications" : "Créer le brouillon"}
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
 * Formulaire de formation en grande modale (plein écran sur mobile). Fermer une
 * saisie en cours demande confirmation. `onSaved(id, isNew)` après enregistrement.
 */
export function TrainingFormDialog({ open, onOpenChange, trainingId, onSaved }) {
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
          className="flex h-dvh max-h-dvh w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-[min(820px,calc(100dvh-3rem))] sm:max-w-[min(1040px,calc(100vw-3rem))] sm:rounded-2xl sm:border sm:border-border/60 sm:shadow-2xl"
        >
          {/* Contenu démonté à la fermeture : formulaire neuf à chaque ouverture */}
          <TrainingForm
            trainingId={trainingId}
            onCancel={requestClose}
            onLoadError={() => onOpenChange(false)}
            onSaved={(id, isNew) => {
              setDirty(false);
              onOpenChange(false);
              onSaved?.(id, isNew);
            }}
            onDirtyChange={setDirty}
            onBusyChange={setBusy}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {trainingId ? "Quitter sans enregistrer ?" : "Abandonner cette formation ?"}
            </AlertDialogTitle>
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
              Quitter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
