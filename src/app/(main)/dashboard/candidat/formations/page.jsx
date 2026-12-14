"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { GraduationCap, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { currentCandidateId, fetchMyBookings } from "@/lib/candidate/candidate";
import { BOOKING_STATUS, formatSessionDates, locationLabel, todayISO } from "@/lib/training/catalog";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusPill,
} from "../../_components/space-ui";
import { AppOnlyNote } from "../_components/app-only-note";

function BookingRow({ booking }) {
  const s = booking.training_sessions;
  const t = s?.trainings;
  const place = t?.location_type === "remote" ? locationLabel("remote") : t?.city;
  return (
    <ListRow
      href={t?.id ? `/formations/${t.id}` : undefined}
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

export default function CandidateTrainingsPage() {
  const [bookings, setBookings] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        setBookings(await fetchMyBookings(await currentCandidateId()));
      } catch (e) {
        console.error("[candidat] formations :", e);
        setBookings([]);
      }
    })();
  }, []);

  if (!bookings) return <PageSkeleton />;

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
                  <BookingRow key={b.id} booking={b} />
                ))}
              </ListGroup>
            </div>
          )}
          {past.length > 0 && (
            <div className="flex flex-col gap-3">
              <SectionTitle>Passées et annulées</SectionTitle>
              <ListGroup>
                {past.map((b) => (
                  <BookingRow key={b.id} booking={b} />
                ))}
              </ListGroup>
            </div>
          )}
        </>
      )}

      <AppOnlyNote>Réservez une session, annulez une réservation et échangez avec le centre depuis l'app.</AppOnlyNote>
    </div>
  );
}
