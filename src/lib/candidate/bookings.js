"use client";

/**
 * Réservation d'une session de formation par le candidat (miroir de
 * wesafe-app/app/training.jsx et components/CandidateBookingsList.jsx).
 * Règles en base : session ouverte (session_is_bookable, P0001), une seule
 * demande active par session (23505), places, notification du centre par trigger.
 * Aucun paiement : le règlement se fait avec le centre.
 */
import { supabase } from "@/lib/supabase/supabaseClient";

export const BOOKING_MESSAGE_MAX = 1000;

export const isBookingActive = (b) => b?.status === "pending" || b?.status === "confirmed";

/** Réservations du candidat pour ces sessions. */
export async function fetchMySessionBookings(candidateId, sessionIds) {
  if (!sessionIds.length) return [];
  const { data, error } = await supabase
    .from("training_bookings")
    .select("id, session_id, status")
    .eq("candidate_id", candidateId)
    .in("session_id", sessionIds);
  if (error) throw error;
  return data ?? [];
}

export async function requestBooking({ candidateId, sessionId, message }) {
  const { error } = await supabase.from("training_bookings").insert({
    session_id: sessionId,
    candidate_id: candidateId,
    candidate_message: message?.trim() || null,
  });
  if (error) throw error;
}

export function bookingErrorMessage(e) {
  if (e?.code === "23505") return "Vous avez déjà une demande en cours pour cette session.";
  if (e?.code === "P0001") return "Cette session n'est plus ouverte à la réservation.";
  return "La demande n'a pas pu être envoyée. Réessayez.";
}

/** Annulation par le candidat (en attente ou confirmée) ; cancelled_by est posé en base. */
export async function cancelBooking(bookingId) {
  const { data, error } = await supabase
    .from("training_bookings")
    .update({ status: "cancelled" })
    .eq("id", bookingId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Annulation refusée.");
}
