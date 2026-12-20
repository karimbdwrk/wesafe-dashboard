"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";

import { Inbox, MessageCircle, Phone, Wallet } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  ListGroup,
  PageHeader,
  PageSkeleton,
  Segmented,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { BookingPaymentSheet, PaymentSummary } from "@/components/training/booking-payment";
import { Button } from "@/components/ui/button";
import { centerHasMessaging } from "@/constants/centerPlans";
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
import { cn } from "@/lib/utils";

import { useConfirm } from "../_components/confirm-dialog";
import { BookingChat } from "./_components/booking-chat";

const initials = (p) =>
  [p?.firstname, p?.lastname]
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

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
  const [center, setCenter] = useState(null);
  const [unread, setUnread] = useState({});
  const [chatBooking, setChatBooking] = useState(null);
  // Ouverture séparée de la réservation : la conversation garde son contenu pendant la fermeture
  const [chatOpen, setChatOpen] = useState(false);
  // Règlement : même principe (contenu gardé pendant la fermeture)
  const [paymentBooking, setPaymentBooking] = useState(null);
  const [paymentOpen, setPaymentOpen] = useState(false);

  // Centre connecté (offre) et messages non lus par réservation
  const loadMessaging = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: c }, { data: rows }] = await Promise.all([
      supabase.from("training_centers").select("id, subscription_status").eq("id", user.id).maybeSingle(),
      supabase.from("training_booking_messages").select("booking_id").neq("sender_id", user.id).eq("is_read", false),
    ]);
    setCenter(c ?? { id: user.id, subscription_status: null });
    const counts = {};
    for (const r of rows ?? []) counts[r.booking_id] = (counts[r.booking_id] ?? 0) + 1;
    setUnread(counts);
  }, []);

  useEffect(() => {
    loadMessaging();
  }, [loadMessaging]);

  // Nouveau message d'un inscrit : le compteur de la réservation se met à jour
  useEffect(() => {
    if (!center?.id) return;
    const channel = supabase
      .channel(`center-booking-unread-${center.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "training_booking_messages" }, (payload) => {
        const m = payload.new;
        if (m.sender_id === center.id) return;
        setUnread((u) => ({ ...u, [m.booking_id]: (u[m.booking_id] ?? 0) + 1 }));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [center?.id]);

  const clearUnread = useCallback((bookingId) => setUnread((u) => ({ ...u, [bookingId]: 0 })), []);

  const load = useCallback(async () => {
    // La RLS limite aux réservations des sessions du centre
    const { data, error } = await supabase
      .from("training_bookings")
      .select(
        "id, candidate_id, status, cancelled_by, candidate_message, created_at, payment_status, payment_method, payment_note, profiles(firstname, lastname, phone), training_sessions(id, start_date, end_date, capacity, seats_taken, trainings(id, title))",
      )
      .order("created_at", { ascending: false });
    if (error) toast.error("Impossible de charger les réservations.");
    setBookings(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Lien d'un email (/go/notification/…) : ?id=<réservation>[&chat=1]
  const [focusId, setFocusId] = useState(null);
  useEffect(() => {
    if (!bookings || focusId !== null) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    setFocusId(id ?? "");
    const b = id && bookings.find((x) => x.id === id);
    if (!b) return;
    window.history.replaceState(null, "", window.location.pathname);
    const current = b.training_sessions?.end_date >= todayISO();
    setFilter(
      current && b.status === "pending" ? "pending" : current && b.status === "confirmed" ? "confirmed" : "history",
    );
    if (params.get("chat")) {
      setChatBooking(b);
      setChatOpen(true);
    }
    setTimeout(() => document.getElementById(`booking-${id}`)?.scrollIntoView({ block: "center" }), 100);
  }, [bookings, focusId]);

  if (!bookings) return <PageSkeleton />;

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
      <PageHeader
        title="Réservations"
        description="Confirmez ou refusez les demandes d'inscription, et suivez leur règlement (payé, financé…). Le paiement se fait directement avec le candidat ou son financeur."
      />

      <Segmented
        label="Filtrer les réservations"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f) => ({ ...f, count: groups[f.key].length }))}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={filter === "pending" ? "Aucune demande à traiter" : "Aucune réservation dans cette liste"}
          description={filter === "pending" ? "Les nouvelles demandes des candidats apparaîtront ici." : undefined}
        />
      ) : (
        <ListGroup>
          {visible.map((b) => {
            const session = b.training_sessions;
            const name = personName(b.profiles);
            const full = b.status === "pending" && seatsLeft(session) === 0;
            const busy = busyId === b.id;
            // Règlement modifiable sur une inscription en attente ou confirmée (règle en base)
            const paymentEditable = ["pending", "confirmed"].includes(b.status);
            const showPayment = paymentEditable || (b.payment_status && b.payment_status !== "unpaid");
            return (
              <li
                key={b.id}
                id={`booking-${b.id}`}
                className={cn("flex scroll-mt-24 gap-3.5 px-4 py-4", focusId === b.id && "bg-primary/5")}
              >
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary text-sm"
                  aria-hidden="true"
                >
                  {initials(b.profiles)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <div className="min-w-0">
                      {/* Profil du candidat (cartes CNAPS, diplômes…), comme pour les candidatures */}
                      <Link
                        href={`/profile/${b.candidate_id}`}
                        target="_blank"
                        rel="noopener"
                        className="font-medium text-[0.9375rem] tracking-[-0.005em] underline-offset-4 hover:underline"
                      >
                        {name}
                      </Link>
                      <p className="text-muted-foreground text-sm">
                        <Link
                          href={`/dashboard/centre/formations/${session?.trainings?.id}`}
                          className="text-foreground/80 underline-offset-4 hover:underline"
                        >
                          {session?.trainings?.title}
                        </Link>
                        {" · "}
                        {formatSessionDates(session?.start_date, session?.end_date)}
                        {" · "}
                        <span className={full ? "text-amber-700 dark:text-amber-300" : undefined}>
                          {session?.seats_taken}/{session?.capacity} inscrits
                        </span>
                      </p>
                    </div>
                    <StatusPill map={BOOKING_STATUS} status={b.status} />
                  </div>

                  {b.candidate_message && (
                    <p className="w-fit max-w-prose rounded-2xl rounded-tl-md bg-muted px-3.5 py-2 text-sm">
                      {b.candidate_message}
                    </p>
                  )}

                  {showPayment && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/60 px-3.5 py-2.5">
                      <PaymentSummary booking={b} />
                      {paymentEditable && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-full text-primary"
                          onClick={() => {
                            setPaymentBooking({ ...b, name });
                            setPaymentOpen(true);
                          }}
                        >
                          <Wallet aria-hidden="true" />
                          Modifier le règlement
                        </Button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
                      <span>
                        Demande du {formatDate(b.created_at)}
                        {b.status === "cancelled" &&
                          (b.cancelled_by === "candidate" ? " · annulée par le candidat" : " · annulée par le centre")}
                      </span>
                      {b.profiles?.phone && (
                        <a
                          href={`tel:${b.profiles.phone}`}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          <Phone className="size-3" aria-hidden="true" />
                          {b.profiles.phone}
                        </a>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="relative rounded-full"
                        onClick={() => {
                          setChatBooking(b);
                          setChatOpen(true);
                        }}
                        aria-label={
                          unread[b.id] ? `Message, ${unread[b.id]} non lu${unread[b.id] > 1 ? "s" : ""}` : undefined
                        }
                      >
                        <MessageCircle aria-hidden="true" />
                        Message
                        {unread[b.id] > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-semibold text-[0.6875rem] text-primary-foreground tabular-nums">
                            {unread[b.id] > 99 ? "99+" : unread[b.id]}
                          </span>
                        )}
                      </Button>
                      {b.status === "pending" && isCurrent(b) && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="rounded-full text-muted-foreground"
                            disabled={busy}
                            onClick={() => reject(b, name)}
                          >
                            Refuser
                          </Button>
                          <Button
                            size="sm"
                            className="rounded-full"
                            disabled={busy || full}
                            title={full ? "Session complète" : undefined}
                            onClick={() => setStatus(b, "confirmed", "Inscription confirmée.")}
                          >
                            {full ? "Session complète" : "Confirmer"}
                          </Button>
                        </>
                      )}
                      {b.status === "confirmed" && isCurrent(b) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-full text-muted-foreground"
                          disabled={busy}
                          onClick={() => cancel(b, name)}
                        >
                          Annuler l&apos;inscription
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ListGroup>
      )}
      {confirmDialog}
      <BookingChat
        booking={chatBooking}
        centerId={center?.id}
        hasMessaging={centerHasMessaging(center?.subscription_status)}
        open={chatOpen}
        onOpenChange={setChatOpen}
        onRead={clearUnread}
      />
      <BookingPaymentSheet
        booking={paymentBooking}
        candidateName={paymentBooking?.name}
        subtitle={paymentBooking?.training_sessions?.trainings?.title}
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        onSaved={load}
      />
    </div>
  );
}
