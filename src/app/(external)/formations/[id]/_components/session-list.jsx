"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";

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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  BOOKING_MESSAGE_MAX,
  bookingErrorMessage,
  fetchMySessionBookings,
  isBookingActive,
  requestBooking,
} from "@/lib/candidate/bookings";
import { useCandidateJobs } from "@/lib/candidate/job-actions";
import { BOOKING_STATUS, formatSessionDates, seatsLeft } from "@/lib/training/catalog";

/*
 * Sessions ouvertes d'une formation, avec la réservation pour un candidat
 * connecté (miroir de wesafe-app/app/training.jsx) : demande envoyée au
 * centre, qui confirme ou non ; aucun paiement sur WeSafe. Visiteur : lien
 * « Se connecter pour réserver ». Entreprise, centre, admin : lecture seule.
 */

export function SessionList({ trainingId, trainingTitle, centerName, sessions }) {
  const { status, profile } = useCandidateJobs();
  const [bookings, setBookings] = useState([]);
  const [target, setTarget] = useState(null);

  const loadBookings = useCallback(async () => {
    if (status !== "candidate" || !profile?.id) return;
    try {
      setBookings(
        await fetchMySessionBookings(
          profile.id,
          sessions.map((s) => s.id),
        ),
      );
    } catch (e) {
      console.error("[formation] réservations :", e);
    }
  }, [status, profile?.id, sessions]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const activeFor = (sessionId) => bookings.find((b) => b.session_id === sessionId && isBookingActive(b));
  const loginHref = `/auth/login?next=${encodeURIComponent(`/formations/${trainingId}#sessions`)}`;

  return (
    <>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/70 bg-card">
        {sessions.map((s) => {
          const left = seatsLeft(s);
          const booking = activeFor(s.id);
          const dates = formatSessionDates(s.start_date, s.end_date);
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{dates}</p>
                {s.schedule_details && (
                  <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{s.schedule_details}</p>
                )}
                <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                  <span className={left <= 3 ? "font-medium text-amber-700 dark:text-amber-400" : undefined}>
                    {left === 1 ? "Dernière place" : `${left} places restantes`}
                  </span>
                  {s.registration_deadline && ` · inscriptions jusqu'au ${formatSessionDates(s.registration_deadline)}`}
                </p>
              </div>
              {booking ? (
                <span
                  className={`shrink-0 rounded-full px-3 py-1 font-medium text-[0.8125rem] ${BOOKING_STATUS[booking.status]?.className ?? "bg-muted"}`}
                >
                  {BOOKING_STATUS[booking.status]?.label}
                </span>
              ) : status === "candidate" ? (
                <Button
                  size="sm"
                  className="shrink-0 rounded-full"
                  onClick={() => setTarget(s)}
                  aria-label={`Réserver la session ${dates}`}
                >
                  Réserver
                </Button>
              ) : status === "anon" ? (
                <Button asChild size="sm" variant="outline" className="shrink-0 rounded-full">
                  <Link href={loginHref}>Se connecter pour réserver</Link>
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {status === "other" && (
        <p className="mt-3 text-[0.8125rem] text-muted-foreground">
          La réservation est réservée aux comptes candidats.
        </p>
      )}

      <BookingDialog
        session={target}
        trainingTitle={trainingTitle}
        centerName={centerName}
        candidateId={profile?.id}
        onClose={() => setTarget(null)}
        onDone={() => {
          setTarget(null);
          loadBookings();
        }}
      />
    </>
  );
}

function BookingDialog({ session, trainingTitle, centerName, candidateId, onClose, onDone }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // Nouveau formulaire à chaque ouverture
  useEffect(() => {
    if (session) {
      setMessage("");
      setError("");
    }
  }, [session]);

  async function send() {
    if (!session || sending) return;
    setSending(true);
    setError("");
    try {
      await requestBooking({ candidateId, sessionId: session.id, message });
      toast.success("Demande envoyée", { description: "Le centre va confirmer votre inscription." });
      onDone();
    } catch (e) {
      console.error("[formation] réservation :", e);
      setError(bookingErrorMessage(e));
    } finally {
      setSending(false);
    }
  }

  const recap = session
    ? [
        ["Formation", trainingTitle],
        ["Session", formatSessionDates(session.start_date, session.end_date)],
        ["Centre", centerName],
      ].filter(([, v]) => v)
    : [];

  return (
    <Dialog open={!!session} onOpenChange={(v) => !v && !sending && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Réserver</DialogTitle>
          <DialogDescription>
            Votre demande est envoyée au centre, qui la confirme ou non. Aucun paiement sur WeSafe : le règlement se
            fait avec le centre.
          </DialogDescription>
        </DialogHeader>

        <dl className="divide-y divide-border/60 rounded-xl border border-border/70 text-sm">
          {recap.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 truncate text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2">
          <Label htmlFor="booking-message">Message au centre</Label>
          <Textarea
            id="booking-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={BOOKING_MESSAGE_MAX}
            rows={4}
            placeholder="Bonjour, je souhaite…"
          />
          <p className="text-muted-foreground text-xs">
            Facultatif : financement envisagé (CPF, France Travail…), questions, disponibilités.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Annuler
          </Button>
          <Button onClick={send} disabled={sending || !candidateId}>
            {sending ? "Envoi…" : "Envoyer ma demande"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
