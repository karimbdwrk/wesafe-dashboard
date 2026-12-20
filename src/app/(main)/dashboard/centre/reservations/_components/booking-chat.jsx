"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";

import { toast } from "sonner";

import { ChatSheet } from "@/app/(main)/dashboard/_components/chat/chat-sheet";
import { supabase } from "@/lib/supabase/supabaseClient";
import { formatSessionDates, personName } from "@/lib/training/catalog";

const FIELDS = "id, sender_id, body, created_at, is_read";
const MAX_LENGTH = 2000; // contrainte de la table (1 à 2 000 caractères)

/**
 * Conversation centre ↔ inscrit d'une réservation (table training_booking_messages,
 * migration 20261219090000 de l'app, miroir de wesafe-app/app/bookingchat.jsx).
 * Règles appliquées en base : le centre écrit avec une offre Plus ou Premium,
 * le candidat écrit dès que son inscription est confirmée (sinon une fois que le centre a écrit),
 * notification au destinataire par trigger. Côté candidat : `meId`, `title`, `canWrite`, `lockedNote`.
 */
export function BookingChat({
  booking,
  centerId,
  hasMessaging,
  open,
  onOpenChange,
  onRead,
  meId,
  title,
  canWrite,
  lockedNote,
  emptyHint,
}) {
  // Expéditeur : le centre (par défaut) ou le candidat inscrit (meId)
  const me = meId ?? centerId;
  const asCandidate = !!meId;
  const bookingId = booking?.id;
  const [messages, setMessages] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const markRead = useCallback(async () => {
    if (!bookingId || !me) return;
    await supabase
      .from("training_booking_messages")
      .update({ is_read: true })
      .eq("booking_id", bookingId)
      .neq("sender_id", me)
      .eq("is_read", false);
    await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("recipient_id", me)
      .eq("type", "training_booking_message")
      .eq("entity_id", bookingId);
    onRead?.(bookingId);
  }, [bookingId, me, onRead]);

  // Messages de la conversation
  useEffect(() => {
    if (!open || !bookingId) return;
    let active = true;
    setLoaded(false);
    setMessages([]);
    setDraft("");
    supabase
      .from("training_booking_messages")
      .select(FIELDS)
      .eq("booking_id", bookingId)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) toast.error("Impossible de charger la conversation.");
        setMessages(data ?? []);
        setLoaded(true);
        markRead();
      });
    return () => {
      active = false;
    };
  }, [open, bookingId, markRead]);

  // Temps réel : nouveaux messages et accusés de lecture
  useEffect(() => {
    if (!open || !bookingId) return;
    const channel = supabase
      .channel(`booking-messages:${bookingId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "training_booking_messages", filter: `booking_id=eq.${bookingId}` },
        (payload) => {
          const msg = payload.new;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.sender_id !== me) markRead();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "training_booking_messages", filter: `booking_id=eq.${bookingId}` },
        (payload) => setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? { ...m, ...payload.new } : m))),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [open, bookingId, me, markRead]);

  // Présence : le trigger n'envoie pas de notification au centre pendant qu'il est sur la conversation
  useEffect(() => {
    if (!open || !bookingId || !me) return;
    const upsert = () =>
      supabase
        .from("user_presence")
        .upsert({ user_id: me, apply_id: bookingId, last_seen: new Date().toISOString() })
        .then(() => undefined);
    upsert();
    const timer = setInterval(upsert, 3000);
    return () => {
      clearInterval(timer);
      supabase
        .from("user_presence")
        .delete()
        .eq("user_id", me)
        .eq("apply_id", bookingId)
        .then(() => undefined);
    };
  }, [open, bookingId, me]);

  async function send() {
    const body = draft.trim();
    if (!body || sending || !bookingId) return;
    setSending(true);
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempId, sender_id: me, body, created_at: new Date().toISOString(), is_read: false, pending: true },
    ]);
    setDraft("");
    const { data, error } = await supabase
      .from("training_booking_messages")
      .insert({ booking_id: bookingId, sender_id: me, body })
      .select(FIELDS)
      .single();
    setSending(false);
    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(body);
      toast.error("Le message n'a pas pu être envoyé.", {
        description:
          asCandidate || hasMessaging
            ? "Réessayez dans un instant."
            : "La messagerie est incluse dans les offres Plus et Premium.",
      });
      return;
    }
    // Le temps réel a pu ajouter le message entre-temps
    setMessages((prev) => {
      const without = prev.filter((m) => m.id !== tempId);
      return without.some((m) => m.id === data.id) ? without : [...without, data];
    });
  }

  const session = booking?.training_sessions;

  return (
    <ChatSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title ?? (personName(booking?.profiles) || "Candidat")}
      subtitle={[session?.trainings?.title, formatSessionDates(session?.start_date, session?.end_date)]
        .filter(Boolean)
        .join(" · ")}
      meId={me}
      loading={!loaded}
      messages={messages.map((m) => ({
        id: m.id,
        sender_id: m.sender_id,
        text: m.body,
        created_at: m.created_at,
        is_read: m.is_read,
        pending: m.pending,
      }))}
      draft={draft}
      onDraftChange={setDraft}
      onSend={send}
      maxLength={MAX_LENGTH}
      canWrite={canWrite ?? hasMessaging}
      lockedNote={
        lockedNote ?? (
          <>
            La messagerie avec vos inscrits est incluse dans les offres Plus et Premium.{" "}
            <Link
              href="/dashboard/abonnement-centre"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Voir les offres
            </Link>
          </>
        )
      }
      emptyHint={
        emptyHint ?? "Écrivez au candidat : il recevra une notification et pourra vous répondre depuis l'app WeSafe."
      }
    />
  );
}
