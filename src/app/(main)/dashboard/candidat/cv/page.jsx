"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  Briefcase,
  Building2,
  CalendarDays,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY, getCategoryLabel } from "@/constants/categories";
import { currentCandidateId } from "@/lib/candidate/candidate";
import {
  deleteExperience,
  fetchMyExperiences,
  formatDuration,
  formatMonth,
  formatMonths,
  saveExperience,
  totalExperienceMonths,
} from "@/lib/candidate/profile";
import { logActivity } from "@/lib/supabase/activity";
import { capitalizeFirst, capitalizeSentences, formatInput } from "@/lib/text-case";
import { cn } from "@/lib/utils";

import { PageHeader, PageSkeleton, Pill, Stat } from "../../_components/space-ui";

// Groupes de métiers, libellés de l'app (curriculumvitae.jsx)
const CATEGORY_GROUP_LABELS = {
  surveillance_humaine: "Surveillance humaine",
  securite_incendie: "Sécurité incendie",
  cynophile: "Cynophile",
  protection_rapprochee: "Protection rapprochée",
  transport_fonds: "Transport de fonds",
  videoprotection: "Vidéoprotection",
  surete_aeroportuaire: "Sûreté aéroportuaire",
  encadrement: "Encadrement",
  specialisation: "Spécialisations",
  formation: "Formation",
};

const CATEGORY_GROUPS = [...new Set(CATEGORY.map((c) => c.category))].map((group) => [
  group,
  CATEGORY.filter((c) => c.category === group),
]);

const EMPTY = {
  title: "",
  category: "",
  company: "",
  location: "",
  start_date: "",
  end_date: "",
  current: false,
  description: "",
};

/** Formulaire d'une expérience (ajout ou modification), dans une fenêtre. */
function ExperienceDialog({ open, onOpenChange, experience, onSave }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      experience
        ? {
            title: experience.title ?? "",
            category: experience.category ?? "",
            company: experience.company ?? "",
            location: experience.location ?? "",
            start_date: experience.start_date?.slice(0, 10) ?? "",
            end_date: experience.end_date?.slice(0, 10) ?? "",
            current: !experience.end_date,
            description: experience.description ?? "",
          }
        : EMPTY,
    );
  }, [open, experience]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Majuscules automatiques pendant la saisie (src/lib/text-case.js), curseur conservé
  const setCased = (key, transform) => (e) => formatInput(e, transform, (v) => setForm((f) => ({ ...f, [key]: v })));
  const today = new Date().toISOString().slice(0, 10);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.category || !form.start_date) {
      return toast.error("Renseignez l'intitulé, le métier et la date de début.");
    }
    if (!form.current && form.end_date && form.end_date < form.start_date) {
      return toast.error("La date de fin est avant la date de début.");
    }
    setSaving(true);
    try {
      await onSave({
        ...form,
        title: capitalizeFirst(form.title),
        company: capitalizeFirst(form.company),
        location: capitalizeFirst(form.location),
        description: capitalizeSentences(form.description),
        end_date: form.current ? "" : form.end_date,
      });
      onOpenChange(false);
    } catch (err) {
      toast.error("Impossible d'enregistrer l'expérience.", { description: err?.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{experience ? "Modifier l'expérience" : "Ajouter une expérience"}</DialogTitle>
          <DialogDescription>Visible par les recruteurs sur votre profil.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp-title">Intitulé du poste</Label>
            <Input
              id="exp-title"
              value={form.title}
              autoCapitalize="sentences"
              onChange={setCased("title", capitalizeFirst)}
              placeholder="Agent de sécurité incendie"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp-category">Métier</Label>
            <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
              <SelectTrigger id="exp-category" className="w-full">
                <SelectValue placeholder="Choisir">
                  {form.category ? getCategoryLabel(form.category) : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_GROUPS.map(([group, items]) => (
                  <SelectGroup key={group}>
                    <SelectLabel>{CATEGORY_GROUP_LABELS[group] ?? group}</SelectLabel>
                    {items.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.acronym} · {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-company">Entreprise</Label>
              <Input
                id="exp-company"
                autoCapitalize="words"
                value={form.company}
                onChange={setCased("company", capitalizeFirst)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-location">Lieu</Label>
              <Input
                id="exp-location"
                autoCapitalize="words"
                value={form.location}
                onChange={setCased("location", capitalizeFirst)}
                placeholder="Paris 8e"
              />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Switch
              id="exp-current"
              checked={form.current}
              onCheckedChange={(v) => setForm((f) => ({ ...f, current: v }))}
            />
            <Label htmlFor="exp-current" className="font-normal">
              J&apos;occupe toujours ce poste
            </Label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-start">Début</Label>
              <Input
                id="exp-start"
                type="date"
                max={today}
                value={form.start_date}
                onChange={set("start_date")}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-end">Fin</Label>
              <Input
                id="exp-end"
                type="date"
                min={form.start_date || undefined}
                max={today}
                value={form.current ? "" : form.end_date}
                onChange={set("end_date")}
                disabled={form.current}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp-description">Missions</Label>
            <Textarea
              id="exp-description"
              rows={4}
              value={form.description}
              autoCapitalize="sentences"
              onChange={setCased("description", capitalizeSentences)}
              placeholder="Rondes, contrôle d'accès, gestion des alarmes…"
            />
          </div>
          <Button type="submit" className="rounded-full" disabled={saving}>
            {saving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
            Enregistrer
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Une expérience sur la frise : point (plein si en poste), carte, actions. */
function ExperienceItem({ exp, last, onEdit, onDelete }) {
  const current = !exp.end_date;
  const [expanded, setExpanded] = useState(false);
  // « Afficher plus » seulement si le texte est vraiment coupé (3 lignes), selon la largeur
  const textRef = useRef(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    const el = textRef.current;
    if (!el || expanded) return;
    const check = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded]);
  return (
    <li className="flex gap-3 sm:gap-4">
      <div className="relative flex w-5 shrink-0 justify-center" aria-hidden="true">
        <span
          className={cn(
            "relative z-10 mt-6 size-3 rounded-full ring-4 ring-background",
            current ? "bg-primary" : "bg-muted-foreground/35",
          )}
        />
        {!last && <span className="absolute top-9 -bottom-6 w-px bg-border" />}
      </div>
      <article className="mb-3 min-w-0 flex-1 rounded-2xl border border-border/60 bg-card p-4 shadow-xs sm:p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="font-semibold text-[1.0625rem] leading-snug tracking-[-0.01em]">{exp.title}</h2>
              {current && <Pill className="bg-primary/10 text-primary">En poste</Pill>}
            </div>
            {(exp.company || exp.location) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-foreground text-sm">
                {exp.company && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="size-3.5 opacity-70" aria-hidden="true" />
                    {exp.company}
                  </span>
                )}
                {exp.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 opacity-70" aria-hidden="true" />
                    {exp.location}
                  </span>
                )}
              </p>
            )}
          </div>
          <div className="-mt-1 -mr-1 flex shrink-0 items-center">
            <Button
              variant="ghost"
              size="icon"
              className="size-9 rounded-full"
              onClick={onEdit}
              aria-label={`Modifier : ${exp.title}`}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 rounded-full"
                  aria-label={`Actions : ${exp.title}`}
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onClick={onDelete}>
                  <Trash2 />
                  Supprimer
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <CalendarDays className="size-3.5 opacity-70" aria-hidden="true" />
            <span className="first-letter:uppercase">{formatMonth(exp.start_date)}</span> –{" "}
            {current ? "aujourd'hui" : formatMonth(exp.end_date)}
          </span>
          <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium text-muted-foreground text-xs tabular-nums">
            {formatDuration(exp.start_date, exp.end_date)}
          </span>
          {exp.category && (
            <span className="rounded-md bg-primary/8 px-1.5 py-0.5 font-medium text-primary text-xs">
              {getCategoryLabel(exp.category)}
            </span>
          )}
        </div>

        {exp.description ? (
          <div className="mt-3 border-border/60 border-t pt-3">
            <p ref={textRef} className={cn("whitespace-pre-line text-sm leading-relaxed", !expanded && "line-clamp-3")}>
              {exp.description}
            </p>
            {(clamped || expanded) && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                aria-expanded={expanded}
              >
                {expanded ? "Afficher moins" : "Afficher plus"}
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="mt-3 flex w-full items-center gap-2 rounded-xl border border-border/70 border-dashed px-3 py-2.5 text-left text-muted-foreground text-sm outline-none transition-colors duration-200 hover:bg-muted/50 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-muted active:duration-0"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            Décrire vos missions : les recruteurs y voient votre savoir-faire.
          </button>
        )}
      </article>
    </li>
  );
}

/** CV du candidat (table experiences) : miroir de wesafe-app/app/curriculumvitae.jsx. */
export default function CandidateCvPage() {
  const [me, setMe] = useState(null);
  const [experiences, setExperiences] = useState(null);
  const [editing, setEditing] = useState(null); // null = fermé, {} = ajout, objet = modification
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (id) => {
    try {
      setExperiences(await fetchMyExperiences(id));
    } catch (e) {
      console.error("[candidat] CV :", e);
      toast.error("Impossible de charger votre CV.");
      setExperiences([]);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const id = await currentCandidateId();
      setMe(id);
      await load(id);
    })();
  }, [load]);

  if (!experiences) return <PageSkeleton />;

  async function handleSave(values) {
    const id = editing?.id ?? null;
    await saveExperience(me, id, values);
    logActivity(me, id ? "experience_updated" : "experience_created");
    toast.success(id ? "Expérience modifiée." : "Expérience ajoutée.");
    await load(me);
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteExperience(toDelete.id);
      logActivity(me, "experience_deleted");
      toast.success("Expérience supprimée.");
      setToDelete(null);
      await load(me);
    } catch (err) {
      toast.error("Impossible de supprimer l'expérience.", { description: err?.message });
    } finally {
      setDeleting(false);
    }
  }

  // En poste d'abord, puis du plus récent au plus ancien
  const sorted = [...experiences].sort(
    (a, b) => Number(!!a.end_date) - Number(!!b.end_date) || String(b.start_date).localeCompare(String(a.start_date)),
  );
  const total = totalExperienceMonths(experiences);
  const trades = new Set(experiences.map((e) => e.category).filter(Boolean)).size;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mon CV"
        description="Vos expériences, visibles par les recruteurs à qui vous postulez."
        actions={
          experiences.length > 0 && (
            <Button className="rounded-full" onClick={() => setEditing({})}>
              <Plus className="mr-1.5 size-4" aria-hidden="true" />
              Ajouter une expérience
            </Button>
          )
        }
      />

      {experiences.length === 0 ? (
        <button
          type="button"
          onClick={() => setEditing({})}
          className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 py-14 text-center outline-none transition-[background-color,transform] duration-150 hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.99] [-webkit-tap-highlight-color:transparent]"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Briefcase className="size-6" aria-hidden="true" />
          </span>
          <span className="mt-1 font-semibold text-[1.0625rem]">Ajoutez votre première expérience</span>
          <span className="max-w-sm text-muted-foreground text-sm leading-relaxed">
            Postes passés et actuels, stages compris : les recruteurs les consultent avant de retenir une candidature.
          </span>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 font-medium text-primary-foreground text-sm">
            <Plus className="size-4" aria-hidden="true" />
            Ajouter une expérience
          </span>
        </button>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-1">
              <Stat label="Expérience totale" value={formatMonths(total) || "—"} />
            </div>
            <Stat label={experiences.length > 1 ? "Postes" : "Poste"} value={experiences.length} />
            <Stat label={trades > 1 ? "Métiers" : "Métier"} value={trades} />
          </div>

          <ol className="flex flex-col" aria-label="Expériences">
            {sorted.map((exp, i) => (
              <ExperienceItem
                key={exp.id}
                exp={exp}
                last={i === sorted.length - 1}
                onEdit={() => setEditing(exp)}
                onDelete={() => setToDelete(exp)}
              />
            ))}
          </ol>
        </>
      )}

      <ExperienceDialog
        open={editing !== null}
        onOpenChange={(v) => !v && setEditing(null)}
        experience={editing?.id ? editing : null}
        onSave={handleSave}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette expérience ?</AlertDialogTitle>
            <AlertDialogDescription>« {toDelete?.title} » sera retirée de votre CV.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
              Supprimer
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
