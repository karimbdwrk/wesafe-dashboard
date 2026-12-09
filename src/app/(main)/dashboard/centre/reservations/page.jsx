"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";

import { Inbox, Phone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  BOOKING_STATUS,
  formatSessionDates,
  personName,
  seatsLeft,
  toastError,
  todayISO,
} from "@/lib/training/catalog";
import { formatDate } from "@/lib/training/training";

import { StatusBadge } from "../../formation/_components/training-ui";
import { CenterPageSkeleton } from "../_components/center-ui";
import { useConfirm } from "../_components/confirm-dialog";

const FILTERS = [
  { key: "pending", label: "À traiter" },
  { key: "confirmed", label: "Confirmées" },
  { key: "history", label: "Historique" },
];

/** Demandes d'inscription aux sessions du centre : confirmer, refuser, annuler. */
export default function CenterBookingsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const [bookings, setBookings] = useState(null);
  const [filter, setFilter] = useState("pending");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    // La RLS limite aux réservations des sessions du centre
    const { data, error } = await supabase
      .from("training_bookings")
      .select(
        "id, status, cancelled_by, candidate_message, created_at, profiles(firstname, lastname, phone), training_sessions(id, start_date, end_date, capacity, seats_taken, trainings(id, title))",
      )
      .order("created_at", { ascending: false });
    if (error) toast.error("Impossible de charger les réservations.");
    setBookings(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!bookings) return <CenterPageSkeleton />;

  const today = todayISO();
  const isCurrent = (b) => b.training_sessions?.end_date >= today;
  const groups = {
    pending: bookings.filter((b) => b.status === "pending" && isCurrent(b)),
    confirmed: bookings.filter((b) => b.status === "confirmed" && isCurrent(b)),
  };
  groups.history = bookings.filter((b) => !groups.pending.includes(b) && !groups.confirmed.includes(b));
  const visible = groups[filter];

  async function setStatus(booking, status, successMessage) {
    setBusyId(booking.id);
    const { error } = await supabase.from("training_bookings").update({ status }).eq("id", booking.id);
    setBusyId(null);
    if (error) return toastError(error);
    toast.success(successMessage);
    load();
  }

  async function reject(b, name) {
    const ok = await confirm({
      title: `Refuser la demande de ${name} ?`,
      description: "Le candidat sera prévenu que sa demande n'est pas retenue.",
      confirmLabel: "Refuser",
      destructive: true,
    });
    if (ok) setStatus(b, "rejected", "Demande refusée.");
  }

  async function cancel(b, name) {
    const ok = await confirm({
      title: `Annuler l'inscription de ${name} ?`,
      description: "Sa place sera libérée et le candidat sera prévenu.",
      cancelLabel: "Garder",
      confirmLabel: "Annuler l'inscription",
      destructive: true,
    });
    if (ok) setStatus(b, "cancelled", "Inscription annulée.");
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-bold text-2xl tracking-tight">Réservations</h1>
        <p className="text-muted-foreground text-sm">
          Confirmez ou refusez les demandes d&apos;inscription. Le règlement se fait directement avec le candidat.
        </p>
      </div>

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          {FILTERS.map((f) => (
            <TabsTrigger key={f.key} value={f.key}>
              {f.label} ({groups[f.key].length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <Inbox className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">
            {filter === "pending" ? "Aucune demande à traiter" : "Aucune réservation dans cette liste"}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((b) => {
            const session = b.training_sessions;
            const name = personName(b.profiles);
            const full = b.status === "pending" && seatsLeft(session) === 0;
            return (
              <li key={b.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{name}</p>
                    <p className="text-muted-foreground text-sm">
                      <Link
                        href={`/dashboard/centre/formations/${session?.trainings?.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {session?.trainings?.title}
                      </Link>
                      {" · "}
                      {formatSessionDates(session?.start_date, session?.end_date)}
                      {" · "}
                      {session?.seats_taken}/{session?.capacity} inscrits
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Demande du {formatDate(b.created_at)}
                      {b.status === "cancelled" &&
                        (b.cancelled_by === "candidate" ? " · annulée par le candidat" : " · annulée par le centre")}
                    </p>
                  </div>
                  <StatusBadge map={BOOKING_STATUS} status={b.status} />
                </div>
                {b.candidate_message && <p className="rounded-lg bg-muted/60 p-3 text-sm">« {b.candidate_message} »</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {b.profiles?.phone ? (
                    <a
                      href={`tel:${b.profiles.phone}`}
                      className="flex items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground"
                    >
                      <Phone className="size-3.5" aria-hidden="true" />
                      {b.profiles.phone}
                    </a>
                  ) : (
                    <span />
                  )}
                  <div className="flex gap-2">
                    {b.status === "pending" && isCurrent(b) && (
                      <>
                        <Button variant="outline" size="sm" disabled={busyId === b.id} onClick={() => reject(b, name)}>
                          Refuser
                        </Button>
                        <Button
                          size="sm"
                          disabled={busyId === b.id || full}
                          title={full ? "Session complète" : undefined}
                          onClick={() => setStatus(b, "confirmed", "Inscription confirmée.")}
                        >
                          {full ? "Session complète" : "Confirmer"}
                        </Button>
                      </>
                    )}
                    {b.status === "confirmed" && isCurrent(b) && (
                      <Button variant="outline" size="sm" disabled={busyId === b.id} onClick={() => cancel(b, name)}>
                        Annuler l&apos;inscription
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {confirmDialog}
    </div>
  );
}
