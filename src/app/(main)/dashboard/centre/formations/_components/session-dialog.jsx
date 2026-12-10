"use client";

import { useEffect, useState } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import { toastError, tomorrowISO } from "@/lib/training/catalog";

const EMPTY = { start_date: "", end_date: "", registration_deadline: "", capacity: "", schedule_details: "" };

/**
 * Ajout (session null) ou modification d'une session programmée.
 * Mêmes règles que l'app (trainingsession.jsx) ; limites d'abonnement en base.
 */
export function SessionDialog({ open, onOpenChange, trainingId, session, onSaved }) {
  const isEdit = !!session;
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      session
        ? {
            start_date: session.start_date,
            end_date: session.end_date,
            registration_deadline: session.registration_deadline ?? "",
            capacity: String(session.capacity),
            schedule_details: session.schedule_details ?? "",
          }
        : EMPTY,
    );
  }, [open, session]);

  const seatsTaken = session?.seats_taken ?? 0;
  const capacity = Number(form.capacity);
  const tomorrow = tomorrowISO();

  let formError = "";
  if (!form.start_date || !form.end_date) formError = "Indiquez les dates de début et de fin.";
  else if (form.end_date < form.start_date) formError = "La fin doit être après le début.";
  else if (form.registration_deadline && form.registration_deadline > form.start_date)
    formError = "La date limite d'inscription doit précéder le début de la session.";
  else if (!form.capacity || !Number.isInteger(capacity) || capacity < 1)
    formError = "Le nombre de places doit être un entier positif.";
  else if (capacity < seatsTaken) formError = `Au moins ${seatsTaken} places : des inscriptions sont déjà confirmées.`;
  else if (!isEdit && form.start_date < tomorrow) formError = "La session doit commencer à partir de demain.";

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    if (formError) return toast.error(formError);
    setSubmitting(true);
    const payload = {
      start_date: form.start_date,
      end_date: form.end_date,
      registration_deadline: form.registration_deadline || null,
      capacity,
      schedule_details: form.schedule_details.trim() || null,
    };
    const { error } = isEdit
      ? await supabase.from("training_sessions").update(payload).eq("id", session.id)
      : await supabase.from("training_sessions").insert({ ...payload, training_id: trainingId });
    setSubmitting(false);
    if (error) return toastError(error, "L'enregistrement de la session a échoué.");
    toast.success(isEdit ? "Session mise à jour." : "Session ajoutée.");
    onOpenChange(false);
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Modifier la session" : "Nouvelle session"}</DialogTitle>
            <DialogDescription>
              {seatsTaken > 0
                ? `${seatsTaken} place${seatsTaken > 1 ? "s" : ""} déjà réservée${seatsTaken > 1 ? "s" : ""}.`
                : "Les candidats pourront réserver jusqu'à la date limite ou la veille du début."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="start_date">Début</Label>
              <Input
                id="start_date"
                type="date"
                min={isEdit ? undefined : tomorrow}
                value={form.start_date}
                onChange={set("start_date")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="end_date">Fin</Label>
              <Input
                id="end_date"
                type="date"
                min={form.start_date || tomorrow}
                value={form.end_date}
                onChange={set("end_date")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="capacity">Places</Label>
              <Input
                id="capacity"
                type="number"
                min={Math.max(1, seatsTaken)}
                step={1}
                value={form.capacity}
                onChange={set("capacity")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="registration_deadline">Date limite d&apos;inscription (facultatif)</Label>
              <Input
                id="registration_deadline"
                type="date"
                max={form.start_date || undefined}
                value={form.registration_deadline}
                onChange={set("registration_deadline")}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="schedule_details">Horaires (facultatif)</Label>
            <Textarea
              id="schedule_details"
              rows={2}
              placeholder="Du lundi au vendredi, 9 h – 17 h"
              value={form.schedule_details}
              onChange={set("schedule_details")}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className="rounded-full"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Annuler
            </Button>
            <Button type="submit" className="rounded-full" disabled={submitting}>
              {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
              {isEdit ? "Enregistrer" : "Ajouter la session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
