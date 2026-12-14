"use client";

import { useEffect, useRef, useState } from "react";

import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";

import { ChatSheet } from "./chat-sheet";

/*
 * Conversation entreprise ↔ candidat d'une candidature (table messages) :
 * présence, indicateur de saisie (broadcast), temps réel, accusés de lecture
 * et notification groupée au candidat. Utilisée par Candidatures et Messagerie.
 * `application` : { id, candidate_id?, profiles: { id, firstname, lastname, avatar_url }, jobs: { title } }
 */

export function MessagingSheet({ open, onClose, application, companyId }) {
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const scrollContainerRef = useRef(null);
  const pendingOptimisticRef = useRef(null);
  const _presenceChannelRef = useRef(null);
  const broadcastChannelRef = useRef(null);
  const presenceIntervalRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const typingStopTimeoutRef = useRef(null);

  const applyId = application?.id;
  const candidateId = application?.profiles?.id ?? application?.candidate_id ?? null;
  const candidateName = `${application?.profiles?.firstname ?? ""} ${application?.profiles?.lastname ?? ""}`.trim();

  // ── Scroll to bottom helper ───────────────────────────────────────────────
  function scrollToBottom(animated = true) {
    setTimeout(
      () => {
        const el = scrollContainerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      },
      animated ? 50 : 0,
    );
  }

  // ── Présence : upsert toutes les 3s + cleanup à la fermeture ─────────────
  useEffect(() => {
    if (!open || !applyId || !companyId) return;

    const upsertPresence = () =>
      supabase.from("user_presence").upsert({
        user_id: companyId,
        apply_id: applyId,
        last_seen: new Date().toISOString(),
      });

    upsertPresence();
    presenceIntervalRef.current = setInterval(upsertPresence, 3000);

    return () => {
      clearInterval(presenceIntervalRef.current);
      supabase
        .from("user_presence")
        .delete()
        .eq("user_id", companyId)
        .eq("apply_id", applyId)
        .then(() => undefined);
    };
  }, [open, applyId, companyId]);

  // ── Broadcast channel : typing / online / offline ─────────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrollToBottom is stable
  useEffect(() => {
    if (!open || !applyId || !companyId) return;

    const broadcastChannel = supabase
      .channel(`conv-${applyId}`)
      .on("broadcast", { event: "typing" }, (payload) => {
        if (payload.payload?.sender_id === companyId) return;
        setIsTyping(true);
        if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
        typingStopTimeoutRef.current = setTimeout(async () => {
          setIsTyping(false);
          // Timeout dépassé → fetch immédiat au cas où le stop n'est pas arrivé
          const { data } = await supabase
            .from("messages")
            .select("*")
            .eq("apply_id", applyId)
            .order("created_at", { ascending: true });
          if (!data) return;
          setMessages((prev) => {
            if (data.length <= prev.filter((m) => !String(m.id).startsWith("temp_")).length) return prev;
            scrollToBottom();
            return data;
          });
        }, 3500);
      })
      .on("broadcast", { event: "typing_stop" }, (payload) => {
        if (payload.payload?.sender_id === companyId) return;
        if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
        setIsTyping(false);

        // Le mobile envoie typing_stop AVANT l'INSERT → on poll en rafale
        // jusqu'à trouver un nouveau message (max 3s)
        let attempts = 0;
        const delays = [200, 400, 700, 1200, 2000];
        let knownCount = 0;
        setMessages((prev) => {
          knownCount = prev.filter((m) => !String(m.id).startsWith("temp_")).length;
          return prev;
        });

        const tryFetch = async () => {
          if (attempts >= delays.length) return;
          const delay = delays[attempts++];
          await new Promise((r) => setTimeout(r, delay));

          const { data } = await supabase
            .from("messages")
            .select("*")
            .eq("apply_id", applyId)
            .order("created_at", { ascending: true });

          if (!data) return;

          if (data.length > knownCount) {
            // Nouveau message trouvé
            const unread = data.filter((m) => m.sender_id !== companyId && !m.is_read);
            if (unread.length > 0) {
              supabase
                .from("messages")
                .update({ is_read: true })
                .in(
                  "id",
                  unread.map((m) => m.id),
                )
                .then(() => undefined);
            }
            setMessages(data);
            scrollToBottom();
          } else {
            // Pas encore arrivé → retry
            tryFetch();
          }
        };
        tryFetch();
      })
      .on("broadcast", { event: "new_message" }, (payload) => {
        if (payload.payload?.message?.sender_id === companyId) return;
        const incomingMsg = payload.payload?.message;
        if (!incomingMsg) return;
        setIsTyping(false);
        if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
        setMessages((prev) => {
          if (prev.some((m) => m.id === incomingMsg.id)) return prev;
          return [...prev, { ...incomingMsg, is_read: true }];
        });
        scrollToBottom();
        // Marquer comme lu
        supabase
          .from("messages")
          .update({ is_read: true })
          .eq("id", incomingMsg.id)
          .then(() => undefined);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          broadcastChannelRef.current = broadcastChannel;
          broadcastChannel.send({
            type: "broadcast",
            event: "online",
            payload: { sender_id: companyId },
          });
        }
      });

    return () => {
      broadcastChannelRef.current?.send({
        type: "broadcast",
        event: "offline",
        payload: { sender_id: companyId },
      });
      broadcastChannelRef.current = null;
      if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
      supabase.removeChannel(broadcastChannel);
    };
  }, [open, applyId, companyId]);

  // ── Chargement initial + realtime (INSERT + UPDATE) ───────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrollToBottom is stable
  useEffect(() => {
    if (!open || !applyId || !companyId) return;

    async function loadMessages() {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("apply_id", applyId)
        .order("created_at", { ascending: true });

      const msgs = data ?? [];
      setMessages(msgs);
      setLoaded(true);
      scrollToBottom(false);

      // Marquer les messages du candidat comme lus
      const unread = msgs.filter((m) => m.sender_id !== companyId && !m.is_read);
      if (unread.length > 0) {
        supabase
          .from("messages")
          .update({ is_read: true })
          .in(
            "id",
            unread.map((m) => m.id),
          )
          .then(() => undefined);
      }

      // Marquer les notifications de cette conversation comme lues
      supabase
        .from("notifications")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq("recipient_id", companyId)
        .eq("entity_type", "message")
        .eq("entity_id", applyId)
        .or("is_read.is.false,is_read.is.null")
        .then(() => undefined);
    }

    loadMessages();

    const channel = supabase
      .channel(`messages:${applyId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `apply_id=eq.${applyId}`,
        },
        async (payload) => {
          const newMsg = payload.new;

          // Si message du candidat → désactiver indicateur + marquer lu
          if (newMsg.sender_id !== companyId) {
            setIsTyping(false);
            if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);

            supabase
              .from("messages")
              .update({ is_read: true })
              .eq("id", newMsg.id)
              .then(() => undefined);

            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              return [...prev, { ...newMsg, is_read: true }];
            });
          } else {
            // Mon propre message : remplacer l'optimiste temporaire
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              const tempIdx = prev.findIndex((m) => typeof m.id === "string" && m.id.startsWith("temp_"));
              if (tempIdx !== -1) {
                const next = [...prev];
                next[tempIdx] = newMsg;
                pendingOptimisticRef.current = null;
                return next;
              }
              return [...prev, newMsg];
            });
          }
          scrollToBottom();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `apply_id=eq.${applyId}`,
        },
        (payload) => {
          setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? payload.new : m)));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [open, applyId, companyId]);

  // ── Polling de secours (si postgres_changes ne reçoit pas) ───────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrollToBottom is stable
  useEffect(() => {
    if (!open || !applyId || !companyId) return;

    const interval = setInterval(async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("apply_id", applyId)
        .order("created_at", { ascending: true });

      if (!data) return;

      setMessages((prev) => {
        // Pas de nouveaux messages
        if (data.length <= prev.filter((m) => !String(m.id).startsWith("temp_")).length) return prev;

        // Marquer les messages reçus comme lus
        const unread = data.filter((m) => m.sender_id !== companyId && !m.is_read);
        if (unread.length > 0) {
          supabase
            .from("messages")
            .update({ is_read: true })
            .in(
              "id",
              unread.map((m) => m.id),
            )
            .then(() => undefined);
        }

        setTimeout(() => scrollToBottom(), 50);
        // Fusionner en conservant les messages optimistes en attente
        const confirmed = data;
        const pending = prev.filter((m) => String(m.id).startsWith("temp_") && pendingOptimisticRef.current === m.id);
        return [...confirmed, ...pending];
      });
    }, 4000);

    return () => clearInterval(interval);
  }, [open, applyId, companyId]);

  // ── Envoi de message ──────────────────────────────────────────────────────
  async function sendMessage() {
    if (!newMsg.trim() || sending || !companyId || !applyId) return;

    const content = newMsg.trim();
    const tempId = `temp_${Date.now()}`;

    // Optimistic update
    pendingOptimisticRef.current = tempId;
    setNewMsg("");
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        apply_id: applyId,
        sender_id: companyId,
        content,
        created_at: new Date().toISOString(),
        is_read: false,
      },
    ]);
    scrollToBottom();

    // Arrêter l'indicateur de saisie
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    broadcastChannelRef.current?.send({
      type: "broadcast",
      event: "typing_stop",
      payload: { sender_id: companyId },
    });

    setSending(true);
    try {
      const { data: insertedMsg, error } = await supabase
        .from("messages")
        .insert({
          apply_id: applyId,
          sender_id: companyId,
          content,
          is_read: false,
        })
        .select()
        .single();

      if (error || !insertedMsg) {
        // Rollback
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        pendingOptimisticRef.current = null;
        setNewMsg(content);
        return;
      }

      // Remplacer l'optimiste si le realtime ne l'a pas déjà fait
      setMessages((prev) => prev.map((m) => (m.id === tempId ? insertedMsg : m)));
      pendingOptimisticRef.current = null;
      logActivity(companyId, "message_send", { applicationId: applyId });

      // Broadcaster pour que le candidat reçoive immédiatement
      broadcastChannelRef.current?.send({
        type: "broadcast",
        event: "new_message",
        payload: { message: insertedMsg },
      });

      // ── Notification groupée pour le candidat ───────────────────────
      if (!candidateId) return;

      // Vérifier si le candidat est actif sur cette conversation
      const { data: presenceData } = await supabase
        .from("user_presence")
        .select("apply_id")
        .eq("user_id", candidateId)
        .eq("apply_id", applyId)
        .gte("last_seen", new Date(Date.now() - 5000).toISOString())
        .single();

      if (presenceData) return; // Candidat actif → pas de notif

      // Supprimer les anciennes notifications de cette conversation
      await supabase.rpc("delete_conversation_notifications", {
        p_recipient_id: candidateId,
        p_apply_id: applyId,
      });

      // Compter les messages non lus de l'entreprise vers le candidat
      const { data: unreadMsgs } = await supabase
        .from("messages")
        .select("id")
        .eq("apply_id", applyId)
        .eq("sender_id", companyId)
        .or("is_read.is.false,is_read.is.null");

      const msgCount = unreadMsgs?.length ?? 1;
      const body = msgCount > 1 ? `${msgCount} nouveaux messages` : "Nouveau message";

      await supabase.from("notifications").insert({
        actor_id: companyId,
        recipient_id: candidateId,
        type: "message",
        title: application?.jobs?.title ?? "Nouveau message",
        entity_type: "message",
        entity_id: applyId,
        body,
        is_read: false,
      });
    } finally {
      setSending(false);
    }
  }

  // ── Indicateur de saisie ──────────────────────────────────────────────────
  function handleTyping(text) {
    setNewMsg(text);

    if (text.length > 0) {
      broadcastChannelRef.current?.send({
        type: "broadcast",
        event: "typing",
        payload: { sender_id: companyId },
      });
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        broadcastChannelRef.current?.send({
          type: "broadcast",
          event: "typing_stop",
          payload: { sender_id: companyId },
        });
        typingTimeoutRef.current = null;
      }, 3000);
    } else {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      broadcastChannelRef.current?.send({
        type: "broadcast",
        event: "typing_stop",
        payload: { sender_id: companyId },
      });
    }
  }

  return (
    <ChatSheet
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={candidateName || "Candidat"}
      subtitle={application?.jobs?.title}
      avatarUrl={application?.profiles?.avatar_url}
      meId={companyId}
      loading={!loaded}
      typing={isTyping}
      messages={messages.map((m) => ({
        id: m.id,
        sender_id: m.sender_id,
        text: m.content,
        created_at: m.created_at,
        is_read: m.is_read,
        pending: String(m.id).startsWith("temp_"),
      }))}
      draft={newMsg}
      onDraftChange={handleTyping}
      onSend={sendMessage}
      emptyHint="Écrivez au candidat : il recevra une notification dans l'app WeSafe."
    />
  );
}
