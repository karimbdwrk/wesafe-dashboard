"use client";

import { Fragment, useCallback, useEffect, useState } from "react";

import Link from "next/link";

import { GraduationCap, MessageCircle, Search } from "lucide-react";
import { toast } from "sonner";

import { PaymentHistory, PaymentSummary } from "@/components/training/booking-payment";
import { Button } from "@/components/ui/button";
import { centerHasMessaging } from "@/constants/centerPlans";
import { cancelBooking } from "@/lib/candidate/bookings";
import { currentCandidateId, fetchBookingMessaging, fetchMyBookings } from "@/lib/candidate/candidate";
import { BOOKING_STATUS, formatSessionDates, locationLabel, todayISO } from "@/lib/training/catalog";
import { cn } from "@/lib/utils";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusPill,
} from "../../_components/space-ui";
import { useConfirm } from "../../centre/_components/confirm-dialog";
import { BookingChat } from "../../centre/reservations/_components/booking-chat";

/** Accès à la conversation avec le centre (mêmes règles que l'app). */
function BookingMessaging({ booking, info, active, onOpen }) {
  const planOk = centerHasMessaging(booking.training_sessions?.trainings?.training_centers?.subscription_status);
  if (!info?.exists && !(active && planOk)) return null;
  return (
    <li className="-mt-1 px-4 pb-4 pl-[3.75rem]" style={{ borderTopWidth: 0 }}>
      <Button variant="outline" size="sm" className="rounded-full" onClick={onOpen}>
        <MessageCircle className="mr-1.5 size-3.5" aria-hidden="true" />
        Messagerie avec le centre
        {info?.unread > 0 && (
          <span className="ml-1.5 rounded-full bg-primary px-1.5 text-primary-foreground text-xs tabular-nums">
            {info.unread}
          </span>
        )}
      </Button>
    </li>
  );
}

/** Annulation d'une inscription à venir (comme dans l'app). */
function BookingCancel({ booking, onCancel }) {
  return (
    <li className="-mt-1 px-4 pb-4 pl-[3.75rem]" style={{ borderTopWidth: 0 }}>
      <Button
        variant="ghost"
        size="sm"
        className="rounded-full text-destructive hover:text-destructive"
        onClick={() => onCancel(booking)}
      >
        Annuler l'inscription
      </Button>
    </li>
  );
}

function BookingRow({ booking, focused }) {
  const s = booking.training_sessions;
  const t = s?.trainings;
  const place = t?.location_type === "remote" ? locationLabel("remote") : t?.city;
  return (
    <ListRow
      href={t?.id ? `/formations/${t.id}` : undefined}
      id={`booking-${booking.id}`}
      className={cn(focused && "bg-primary/5")}
      icon={GraduationCap}
      title={t?.title ?? "Formation"}
      subtitle={[
        s && formatSessionDates(s.start_date, s.end_date),
        t?.training_centers?.name,
        place,
        s?.schedule_details,
      ]
        .filter(Boolean)
        .join(" · ")}
      trailing={<StatusPill map={BOOKING_STATUS} status={booking.status} />}
    />
  );
}

/** Suivi du règlement renseigné par le centre, avec l'historique dépliable. */
function BookingPayment({ booking, active }) {
  if (!active && (!booking.payment_status || booking.payment_status === "unpaid")) return null;
  return (
    // Rattaché à la ligne de la formation : pas de séparateur entre les deux
    <li className="-mt-1 flex flex-col gap-2 px-4 pb-4 pl-[3.75rem]" style={{ borderTopWidth: 0 }}>
      <PaymentSummary booking={booking} candidate />
      {booking.payment_updated_at ? (
        <details className="group">
          <summary className="w-fit cursor-pointer list-none font-medium text-primary text-sm underline-offset-4 hover:underline">
            <span className="group-open:hidden">Voir le suivi du règlement</span>
            <span className="hidden group-open:inline">Masquer le suivi</span>
          </summary>
          <div className="mt-3">
            <PaymentHistory bookingId={booking.id} candidate />
          </div>
        </details>
      ) : (
        <p className="text-muted-foreground text-xs">
          Le règlement se fait directement auprès du centre, qui indiquera ici son avancement.
        </p>
      )}
    </li>
  );
}

export default function CandidateTrainingsPage() {
  const [bookings, setBookings] = useState(null);
  const [me, setMe] = useState(null);
  const [messaging, setMessaging] = useState({});
  const [chatBooking, setChatBooking] = useState(null);
  // Ouverture séparée : la conversation garde son contenu pendant la fermeture
  const [chatOpen, setChatOpen] = useState(false);
  const [focusId, setFocusId] = useState(null);

  const load = useCallback(async () => {
    try {
      const id = await currentCandidateId();
      const list = await fetchMyBookings(id);
      setMe(id);
      setBookings(list);
      setMessaging(
        await fetchBookingMessaging(
          id,
          list.map((b) => b.id),
        ),
      );
    } catch (e) {
      console.error("[candidat] formations :", e);
      setBookings([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Lien d'un email (/go/notification/…) : ?id=<réservation>[&chat=1]
  useEffect(() => {
    if (!bookings || focusId !== null) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    setFocusId(id ?? "");
    const b = id && bookings.find((x) => x.id === id);
    if (!b) return;
    window.history.replaceState(null, "", window.location.pathname);
    if (params.get("chat")) {
      setChatBooking(b);
      setChatOpen(true);
    }
    setTimeout(() => document.getElementById(`booking-${id}`)?.scrollIntoView({ block: "center" }), 100);
  }, [bookings, focusId]);

  const [confirm, confirmDialog] = useConfirm();

  async function cancel(booking) {
    const ok = await confirm({
      title: "Annuler votre inscription ?",
      description:
        booking.status === "confirmed"
          ? "Votre place sera libérée. Prévenez aussi le centre si un financement était en cours."
          : "Votre demande sera retirée.",
      confirmLabel: "Annuler l'inscription",
      cancelLabel: "Garder",
      destructive: true,
    });
    if (!ok) return;
    try {
      await cancelBooking(booking.id);
      toast("Inscription annulée");
      load();
    } catch (e) {
      console.error("[candidat] annulation :", e);
      toast.error("Impossible d'annuler l'inscription.");
    }
  }

  const clearUnread = useCallback(
    (bookingId) => setMessaging((m) => (m[bookingId] ? { ...m, [bookingId]: { ...m[bookingId], unread: 0 } } : m)),
    [],
  );

  if (!bookings) return <PageSkeleton />;

  const openChat = (b) => {
    setChatBooking(b);
    setChatOpen(true);
  };
  const chatCenter = chatBooking?.training_sessions?.trainings?.training_centers;
  const chatInfo = chatBooking ? messaging[chatBooking.id] : null;
  const chatPlanOk = centerHasMessaging(chatCenter?.subscription_status);
  const chatCanWrite = chatPlanOk && (chatBooking?.status === "confirmed" || !!chatInfo?.centerHasWritten);

  const today = todayISO();
  const upcoming = bookings.filter(
    (b) => ["pending", "confirmed"].includes(b.status) && (b.training_sessions?.end_date ?? "") >= today,
  );
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Mes formations"
        description="Vos réservations de sessions. Le centre confirme votre place, et le paiement se fait directement auprès de lui."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/formations">
              <Search className="mr-1.5 size-4" aria-hidden="true" />
              Trouver une formation
            </Link>
          </Button>
        }
      />

      {bookings.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Aucune réservation"
          description="SSIAP, SST, APS, recyclages : comparez les sessions des centres vérifiés près de chez vous."
          action={
            <Button asChild size="sm" className="rounded-full">
              <Link href="/formations">Voir les formations</Link>
            </Button>
          }
        />
      ) : (
        <>
          {upcoming.length > 0 && (
            <div className="flex flex-col gap-3">
              <SectionTitle>À venir</SectionTitle>
              <ListGroup>
                {upcoming.map((b) => (
                  <Fragment key={b.id}>
                    <BookingRow booking={b} focused={focusId === b.id} />
                    <BookingMessaging booking={b} info={messaging[b.id]} active onOpen={() => openChat(b)} />
                    <BookingPayment booking={b} active />
                    <BookingCancel booking={b} onCancel={cancel} />
                  </Fragment>
                ))}
              </ListGroup>
            </div>
          )}
          {past.length > 0 && (
            <div className="flex flex-col gap-3">
              <SectionTitle>Passées et annulées</SectionTitle>
              <ListGroup>
                {past.map((b) => (
                  <Fragment key={b.id}>
                    <BookingRow booking={b} focused={focusId === b.id} />
                    <BookingMessaging booking={b} info={messaging[b.id]} onOpen={() => openChat(b)} />
                    <BookingPayment booking={b} />
                  </Fragment>
                ))}
              </ListGroup>
            </div>
          )}
        </>
      )}

      {confirmDialog}

      {chatBooking && me && (
        <BookingChat
          booking={chatBooking}
          meId={me}
          title={chatCenter?.name ?? "Centre de formation"}
          open={chatOpen}
          onOpenChange={(open) => {
            setChatOpen(open);
            if (!open) load();
          }}
          onRead={clearUnread}
          canWrite={chatCanWrite}
          lockedNote={
            !chatPlanOk
              ? "La messagerie n'est pas disponible avec ce centre."
              : ["pending"].includes(chatBooking.status)
                ? "Vous pourrez écrire au centre dès qu'il aura confirmé votre inscription, ou répondre s'il vous écrit."
                : "Cette inscription n'est plus active : la conversation est en lecture seule."
          }
          emptyHint="Posez votre question au centre : il recevra une notification."
        />
      )}
    </div>
  );
}
