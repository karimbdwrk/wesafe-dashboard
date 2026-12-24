"use client";

import { useCallback, useEffect, useState } from "react";

import { Briefcase, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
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
  saveExperience,
} from "@/lib/candidate/profile";
import { logActivity } from "@/lib/supabase/activity";

import { EmptyState, ListGroup, PageHeader, PageSkeleton } from "../../_components/space-ui";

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
      await onSave({ ...form, end_date: form.current ? "" : form.end_date });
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
              onChange={set("title")}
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
              <Input id="exp-company" value={form.company} onChange={set("company")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="exp-location">Lieu</Label>
              <Input id="exp-location" value={form.location} onChange={set("location")} placeholder="Paris 8e" />
            </div>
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
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp-description">Missions</Label>
            <Textarea
              id="exp-description"
              rows={4}
              value={form.description}
              onChange={set("description")}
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

  const addButton = (
    <Button className="rounded-full" onClick={() => setEditing({})}>
      <Plus className="mr-1.5 size-4" aria-hidden="true" />
      Ajouter une expérience
    </Button>
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Mon CV"
        description="Vos expériences, visibles par les recruteurs à qui vous postulez."
        actions={experiences.length > 0 && addButton}
      />

      {experiences.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Aucune expérience"
          description="Ajoutez vos postes passés et actuels : les recruteurs les consultent avant de retenir une candidature."
          action={addButton}
        />
      ) : (
        <ListGroup>
          {experiences.map((exp) => (
            <li key={exp.id} className="flex items-start gap-3.5 px-4 py-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                <Briefcase className="size-[1.125rem]" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-[0.9375rem] tracking-[-0.005em]">{exp.title}</p>
                <p className="text-muted-foreground text-sm">
                  {[exp.company, exp.location, exp.category && getCategoryLabel(exp.category)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-0.5 text-muted-foreground text-sm">
                  {formatMonth(exp.start_date)} – {exp.end_date ? formatMonth(exp.end_date) : "aujourd'hui"}
                  <span className="text-muted-foreground/70"> · {formatDuration(exp.start_date, exp.end_date)}</span>
                </p>
                {exp.description && (
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{exp.description}</p>
                )}
              </div>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-8 shrink-0 rounded-full" aria-label="Actions">
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setEditing(exp)}>
                    <Pencil />
                    Modifier
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => setToDelete(exp)}>
                    <Trash2 />
                    Supprimer
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ListGroup>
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
