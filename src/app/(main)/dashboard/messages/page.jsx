"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import Link from "next/link";

import { ArrowUp, ChevronLeft, ExternalLink, MessageSquare } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { toast } from "sonner";

import { useNotifications } from "@/app/(main)/dashboard/_components/notification-context";
import { SearchField, Segmented } from "@/app/(main)/dashboard/_components/space-ui";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { hasPrioritySupport } from "@/lib/company-plans";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";
import { sendSupportNotification } from "@/server/server-actions";

/**
 * Messagerie support (super admin) : liste des conversations à gauche,
 * fil de discussion à droite (plein écran sur mobile). Présence, saisie en
 * cours et accusés de lecture passent par des canaux broadcast Supabase.
 * Support prioritaire (Standard+ et Premium, lib/company-plans) : les conversations
 * non lues de ces entreprises passent en tête, avec la pastille « Prioritaire ».
 */

const SUPERADMIN_ID = "c5f72d6f-7ab4-4e19-8b3b-12714740efad";
const SPRING = { type: "spring", bounce: 0, duration: 0.35 };
// Deux messages du même auteur à moins de 5 min forment un groupe
const GROUP_GAP_MS = 5 * 60 * 1000;

const KIND_LABEL = {
  candidate: "Candidat",
  company: "Entreprise",
  center: "Centre de formation",
  unknown: "Utilisateur",
};

const FILTERS = [
  { key: "all", label: "Toutes" },
  { key: "unread", label: "Non lues" },
  { key: "priority", label: "Prioritaires" },
];

const byLastMessage = (a, b) => (b.lastMessage?.created_at ?? "").localeCompare(a.lastMessage?.created_at ?? "");

function timeLabel(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.ceil((startOfToday - d) / 86400000);
  if (d >= startOfToday) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (diffDays <= 1) return "Hier";
  if (diffDays < 7) return d.toLocaleDateString("fr-FR", { weekday: "long" });
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function dayLabel(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (d >= startOfToday) return "Aujourd'hui";
  if (d >= new Date(startOfToday - 86400000)) return "Hier";
  return d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}

const fullTime = (dateStr) => new Date(dateStr).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function Avatar({ info, online, size = "md" }) {
  const [failed, setFailed] = useState(null);
  const name = info?.name ?? "";
  const letters =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "?";
  const box = size === "sm" ? "size-9 text-xs" : "size-11 text-sm";
  return (
    <span className="relative shrink-0">
      {info?.avatar && failed !== info.avatar ? (
        // biome-ignore lint/performance/noImgElement: avatar Supabase Storage
        <img
          src={info.avatar}
          alt=""
          onError={() => setFailed(info.avatar)}
          className={cn(box, "rounded-full border border-border/60 bg-white object-cover")}
        />
      ) : (
        <span
          className={cn(
            box,
            "flex items-center justify-center rounded-full bg-gradient-to-b from-muted-foreground/45 to-muted-foreground/70 font-semibold text-white",
          )}
        >
          {letters}
        </span>
      )}
      {online && (
        <span
          className="absolute right-0 bottom-0 size-3 rounded-full bg-green-500 ring-2 ring-background"
          role="img"
          aria-label="En ligne"
        />
      )}
    </span>
  );
}

function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={SPRING}
      style={{ transformOrigin: "bottom left" }}
      className="mt-1 flex w-fit items-center gap-1 rounded-[1.15rem] bg-muted px-4 py-3 dark:bg-white/10"
      aria-label="En train d'écrire"
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </motion.div>
  );
}

function ConversationRow({ conv, info, active, online, onSelect }) {
  const last = conv.lastMessage;
  const fromMe = last?.sender_id === SUPERADMIN_ID;
  const unread = conv.unread > 0;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(conv)}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 [-webkit-tap-highlight-color:transparent]",
          active ? "bg-primary/10" : "hover:bg-muted/70 active:bg-muted",
        )}
      >
        <Avatar info={info} online={online} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={cn("truncate text-[0.9375rem]", unread ? "font-semibold" : "font-medium")}>
              {conv.participantId ? (info?.name ?? "…") : "Conversation"}
            </span>
            {info?.priority && (
              <span
                className="shrink-0 rounded-full bg-amber-500/12 px-1.5 font-semibold text-[0.625rem] text-amber-700 uppercase leading-4 tracking-[0.04em] dark:text-amber-300"
                title="Entreprise Standard+ ou Premium : support prioritaire"
              >
                Prioritaire
              </span>
            )}
            {last && (
              <span
                className={cn(
                  "ml-auto shrink-0 text-xs tabular-nums",
                  unread ? "font-medium text-primary" : "text-muted-foreground",
                )}
              >
                {timeLabel(last.created_at)}
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={cn("line-clamp-1 flex-1 text-sm", unread ? "text-foreground" : "text-muted-foreground")}>
              {last ? `${fromMe ? "Vous : " : ""}${last.content}` : "Pas encore de message"}
            </span>
            {unread && (
              <span className="min-w-5 shrink-0 rounded-full bg-primary px-1.5 text-center font-semibold text-[0.6875rem] text-primary-foreground tabular-nums leading-5">
                {conv.unread}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Fil de messages : séparateurs par jour, bulles groupées, accusé « Lu » sous le dernier envoi. */
function MessageThread({ messages, isTyping, freshIds }) {
  const lastMineId = messages.findLast((m) => m.sender_id === SUPERADMIN_ID)?.id;
  return (
    <ol className="flex flex-col">
      {messages.map((msg, i) => {
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const isMe = msg.sender_id === SUPERADMIN_ID;
        const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(msg.created_at).toDateString();
        const joinsPrev =
          !newDay &&
          prev.sender_id === msg.sender_id &&
          new Date(msg.created_at) - new Date(prev.created_at) < GROUP_GAP_MS;
        const joinsNext =
          next &&
          next.sender_id === msg.sender_id &&
          new Date(next.created_at).toDateString() === new Date(msg.created_at).toDateString() &&
          new Date(next.created_at) - new Date(msg.created_at) < GROUP_GAP_MS;
        const fresh = freshIds.has(msg.id);
        return (
          <li key={msg.id} className="flex flex-col">
            {newDay && (
              <p className="py-4 text-center font-medium text-muted-foreground text-xs first-letter:uppercase">
                {dayLabel(msg.created_at)}
              </p>
            )}
            <motion.div
              initial={fresh ? { opacity: 0, y: 12, scale: 0.96 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={SPRING}
              style={{ transformOrigin: isMe ? "bottom right" : "bottom left" }}
              className={cn(
                "flex max-w-[min(75%,34rem)] flex-col",
                isMe ? "items-end self-end" : "items-start self-start",
                joinsPrev ? "mt-0.5" : "mt-2",
              )}
            >
              <p
                title={fullTime(msg.created_at)}
                className={cn(
                  "whitespace-pre-wrap break-words rounded-[1.15rem] px-3.5 py-2 text-[0.9375rem] leading-snug",
                  isMe ? "bg-primary text-primary-foreground" : "bg-muted text-foreground dark:bg-white/10",
                  isMe && joinsPrev && "rounded-tr-md",
                  isMe && joinsNext && "rounded-br-md",
                  !isMe && joinsPrev && "rounded-tl-md",
                  !isMe && joinsNext && "rounded-bl-md",
                )}
              >
                {msg.content}
              </p>
              {!joinsNext && (
                <span className="mt-1 px-1 text-[0.6875rem] text-muted-foreground tabular-nums">
                  {fullTime(msg.created_at)}
                  {msg.id === lastMineId && (
                    <span className={cn("font-medium", msg.is_read && "text-foreground/70")}>
                      {" · "}
                      {msg.is_read ? "Lu" : "Distribué"}
                    </span>
                  )}
                </span>
              )}
            </motion.div>
          </li>
        );
      })}
      {isTyping && (
        <li>
          <TypingIndicator />
        </li>
      )}
    </ol>
  );
}

export default function Page() {
  const { fetchCount, setActiveConversationId } = useNotifications();
  // Répondre : droit « Modifier » de la messagerie support (super admin : toujours)
  const canReply = can(useAdminAccess(), "support", "update");

  const [loaded, setLoaded] = useState(false);
  const [conversations, setConversations] = useState([]);
  // userId → { name, kind, avatar }
  const [actorInfo, setActorInfo] = useState({});
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  // Présence globale : userId → boolean, persisté entre les changements de conv
  const [onlineUsers, setOnlineUsers] = useState({});
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  // Suivre le bas du fil tant que l'admin n'est pas remonté dans l'historique
  const stickToBottomRef = useRef(true);
  // Messages présents à l'ouverture : affichés sans animation
  const [freshIds, setFreshIds] = useState(() => new Set());
  // Timeouts de présence par userId
  const onlineTimeoutsRef = useRef({});
  // Canaux broadcast persistants par convId (ne sont JAMAIS détruits pendant la session)
  const channelsByConvIdRef = useRef({});
  // Canal de la conv active (alias vers channelsByConvIdRef[selected.id])
  const convChannelRef = useRef(null);
  const selectedRef = useRef(null);

  const markFresh = (id) => setFreshIds((prev) => new Set(prev).add(id));

  // biome-ignore lint/correctness/useExhaustiveDependencies: chargement initial unique ; loadActorInfo change à chaque rendu
  useEffect(() => {
    supabase
      .from("support_conversations")
      .select("*, support_messages(id, content, created_at, sender_id, is_read)")
      .order("created_at", { ascending: false })
      .then(async ({ data, error }) => {
        if (error) {
          // Fallback : construire conversations depuis les messages directement
          const { data: msgs } = await supabase
            .from("support_messages")
            .select("*")
            .order("created_at", { ascending: false });

          setLoaded(true);
          if (!msgs) return;

          // Grouper par conversation_id
          const convMap = {};
          msgs.forEach((m) => {
            if (!convMap[m.conversation_id]) {
              convMap[m.conversation_id] = {
                id: m.conversation_id,
                lastMessage: m,
                unread: 0,
                participantId: m.sender_id !== SUPERADMIN_ID ? m.sender_id : null,
              };
            }
            if (!m.is_read && m.sender_id !== SUPERADMIN_ID) {
              convMap[m.conversation_id].unread++;
            }
          });

          const convList = Object.values(convMap).sort(byLastMessage);
          setConversations(convList);
          await loadActorInfo(convList.map((c) => c.participantId).filter(Boolean));
        } else {
          const convList = (data ?? [])
            .map((c) => {
              const msgs = c.support_messages ?? [];
              const sorted = [...msgs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
              const unread = msgs.filter((m) => !m.is_read && m.sender_id !== SUPERADMIN_ID).length;
              // L'interlocuteur est le propriétaire de la conversation (user_id), même sans message de sa part
              const participantId = c.user_id ?? msgs.find((m) => m.sender_id !== SUPERADMIN_ID)?.sender_id ?? null;
              return { ...c, lastMessage: sorted[0] ?? null, unread, participantId };
            })
            .sort(byLastMessage);
          setConversations(convList);
          setLoaded(true);
          await loadActorInfo(convList.map((c) => c.participantId).filter(Boolean));
        }
      });
  }, []);

  // ── Realtime global : mise à jour de la liste des conversations ──────
  // biome-ignore lint/correctness/useExhaustiveDependencies: abonnement unique pour la session ; loadActorInfo change à chaque rendu
  useEffect(() => {
    const listChannel = supabase
      .channel("all-messages-list")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages" }, (payload) => {
        const msg = payload.new;
        const isFromOther = msg.sender_id !== SUPERADMIN_ID;
        setConversations((prev) => {
          const convId = msg.conversation_id;
          const exists = prev.find((c) => c.id === convId);
          let updated;
          if (exists) {
            if (!exists.participantId && isFromOther) loadActorInfo([msg.sender_id]);
            updated = prev.map((c) => {
              if (c.id !== convId) return c;
              const isSelected = selectedRef.current?.id === convId;
              return {
                ...c,
                lastMessage: msg,
                participantId: c.participantId ?? (isFromOther ? msg.sender_id : null),
                // Incrémenter non-lu seulement si conv non active et message entrant
                unread: isFromOther && !isSelected ? (c.unread ?? 0) + 1 : c.unread,
              };
            });
          } else {
            // Nouvelle conversation inconnue : l'ajouter
            const newConv = {
              id: convId,
              lastMessage: msg,
              unread: isFromOther ? 1 : 0,
              participantId: isFromOther ? msg.sender_id : null,
            };
            updated = [...prev, newConv];
            if (newConv.participantId) loadActorInfo([newConv.participantId]);
          }
          return updated.sort(byLastMessage);
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(listChannel);
    };
  }, []);

  // Marque un user comme en ligne et programme son expiration (30s sans signal)
  function markUserOnline(userId) {
    if (!userId) return;
    setOnlineUsers((prev) => ({ ...prev, [userId]: true }));
    clearTimeout(onlineTimeoutsRef.current[userId]);
    onlineTimeoutsRef.current[userId] = setTimeout(() => {
      setOnlineUsers((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    }, 30_000);
  }

  async function loadActorInfo(ids) {
    if (!ids.length) return;
    const unique = [...new Set(ids)];
    const [{ data: profiles }, { data: companies }, { data: centers }] = await Promise.all([
      supabase.from("profiles").select("id, firstname, lastname, avatar_url").in("id", unique),
      supabase.from("companies").select("id, name, logo_url, subscription_status").in("id", unique),
      supabase.from("training_centers").select("id, name, logo_url").in("id", unique),
    ]);
    // Compte introuvable (supprimé, ou rôle sans fiche lisible) : libellé neutre plutôt que « … »
    const map = Object.fromEntries(unique.map((id) => [id, { name: "Utilisateur", kind: "unknown", avatar: null }]));
    profiles?.forEach((p) => {
      map[p.id] = {
        name: `${p.firstname || ""} ${p.lastname || ""}`.trim() || "Candidat",
        kind: "candidate",
        avatar: p.avatar_url,
      };
    });
    companies?.forEach((c) => {
      map[c.id] = {
        name: c.name || "Entreprise",
        kind: "company",
        avatar: c.logo_url,
        priority: hasPrioritySupport(c.subscription_status),
      };
    });
    centers?.forEach((c) => {
      map[c.id] = { name: c.name || "Centre de formation", kind: "center", avatar: c.logo_url };
    });
    setActorInfo((prev) => ({ ...prev, ...map }));
  }

  // Charger les messages d'une conversation
  async function selectConversation(conv) {
    if (selected?.id === conv.id) return;
    setActiveConversationId(conv.id);
    selectedRef.current = conv;
    setSelected(conv);
    setMessages([]);
    setFreshIds(new Set());
    setLoadingThread(true);
    stickToBottomRef.current = true;
    const { data } = await supabase
      .from("support_messages")
      .select("*")
      .eq("conversation_id", conv.id)
      .order("created_at", { ascending: true });
    // L'admin a pu changer de conversation pendant le chargement
    if (selectedRef.current?.id !== conv.id) return;
    setMessages(data ?? []);
    setLoadingThread(false);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));

    // Marquer comme lus
    await supabase
      .from("support_messages")
      .update({ is_read: true })
      .eq("conversation_id", conv.id)
      .eq("is_read", false)
      .neq("sender_id", SUPERADMIN_ID);

    // Mettre à jour le badge directement via le contexte
    fetchCount();

    setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, unread: 0 } : c)));
  }

  function closeConversation() {
    selectedRef.current = null;
    setSelected(null);
  }

  // Envoyer un message (le champ est vidé tout de suite, restauré en cas d'échec)
  async function sendMessage(e) {
    e?.preventDefault();
    const content = input.trim();
    if (!content || !selected || sending) return;
    const conv = selected;
    setSending(true);
    setInput("");
    stickToBottomRef.current = true;
    const { data, error } = await supabase
      .from("support_messages")
      .insert({ conversation_id: conv.id, sender_id: SUPERADMIN_ID, content, is_read: false })
      .select()
      .single();
    setSending(false);
    if (error || !data) {
      setInput((current) => current || content);
      toast.error("Le message n'a pas été envoyé.", { description: error?.message });
      return;
    }
    markFresh(data.id);
    if (selectedRef.current?.id === conv.id) setMessages((prev) => [...prev, data]);
    // Broadcaster le message pour que l'app user le reçoive immédiatement
    // sans dépendre du CDC postgres_changes (plus fiable)
    convChannelRef.current?.send({ type: "broadcast", event: "new_message", payload: data });
    // Notification uniquement si le participant n'est pas en ligne sur la conversation
    // Passe par une server action (service_role) pour bypasser les RLS Supabase
    if (conv.participantId && !onlineUsers[conv.participantId]) {
      sendSupportNotification({
        recipientId: conv.participantId,
        conversationId: conv.id,
        messageContent: data.content,
      });
    }
    setConversations((prev) =>
      prev.map((c) => (c.id === conv.id ? { ...c, lastMessage: data } : c)).sort(byLastMessage),
    );
  }

  // Défilement : en bas à l'ouverture et à chaque nouveau message, sauf si l'admin relit l'historique
  // biome-ignore lint/correctness/useExhaustiveDependencies: déclenché par l'arrivée de messages
  useLayoutEffect(() => {
    const el = messagesContainerRef.current;
    if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, isTyping, selected?.id]);

  // ── Canaux broadcast persistants pour TOUTES les convs ────────────────
  // Chaque canal reste abonné toute la session → présence reçue même quand
  // l'admin est sur une autre conversation.
  // biome-ignore lint/correctness/useExhaustiveDependencies: markUserOnline is intentionally excluded — it changes on every render
  useEffect(() => {
    conversations.forEach((conv) => {
      if (!conv.participantId) return;
      if (channelsByConvIdRef.current[conv.id]) return; // déjà abonné

      const ch = supabase.channel(`conv-${conv.id}`, {
        config: { broadcast: { self: false } },
      });

      ch.on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload?.sender_id === SUPERADMIN_ID) return;
        markUserOnline(conv.participantId);
        if (selectedRef.current?.id === conv.id) {
          setIsTyping(true);
          clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => setIsTyping(false), 3000);
        }
      })
        .on("broadcast", { event: "online" }, ({ payload }) => {
          if (payload?.sender_id === SUPERADMIN_ID) return;
          markUserOnline(conv.participantId);
        })
        .on("broadcast", { event: "pong" }, ({ payload }) => {
          if (payload?.sender_id === SUPERADMIN_ID) return;
          markUserOnline(conv.participantId);
        })
        .on("broadcast", { event: "read_receipt" }, ({ payload }) => {
          if (payload?.sender_id === SUPERADMIN_ID) return;
          markUserOnline(conv.participantId);
          if (selectedRef.current?.id === conv.id) {
            setMessages((prev) => prev.map((m) => (m.sender_id === SUPERADMIN_ID ? { ...m, is_read: true } : m)));
          }
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            // Ping pour détecter si le participant est déjà en ligne
            ch.send({ type: "broadcast", event: "ping", payload: { sender_id: SUPERADMIN_ID } });
          }
        });

      channelsByConvIdRef.current[conv.id] = ch;
    });
  }, [conversations.length]); // re-run seulement quand une nouvelle conv apparaît

  // Nettoyage global à la fermeture du composant
  useEffect(() => {
    return () => {
      Object.values(channelsByConvIdRef.current).forEach((ch) => {
        supabase.removeChannel(ch);
      });
      channelsByConvIdRef.current = {};
      Object.values(onlineTimeoutsRef.current).forEach(clearTimeout);
    };
  }, []);

  // ── Realtime par conversation active : messages DB + ping continu ──────
  // biome-ignore lint/correctness/useExhaustiveDependencies: markUserOnline intentionally excluded — it changes on every render
  useEffect(() => {
    if (!selected) return;
    selectedRef.current = selected;
    setIsTyping(false);
    clearTimeout(typingTimeoutRef.current);

    // Pointer convChannelRef vers le canal de cette conv (peut être déjà créé)
    const refSync = setTimeout(() => {
      const ch = channelsByConvIdRef.current[selected.id];
      convChannelRef.current = ch ?? null;
      // Ping immédiat en entrant dans la conv
      ch?.send({ type: "broadcast", event: "ping", payload: { sender_id: SUPERADMIN_ID } });
    }, 150);

    // Ping continu toutes les 5s pour maintenir la détection
    const pingInterval = setInterval(() => {
      channelsByConvIdRef.current[selected.id]?.send({
        type: "broadcast",
        event: "ping",
        payload: { sender_id: SUPERADMIN_ID },
      });
    }, 5000);

    // Postgres Changes — nouveaux messages + confirmations de lecture
    const msgChannel = supabase
      .channel(`db-messages-${selected.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `conversation_id=eq.${selected.id}`,
        },
        (payload) => {
          const msg = payload.new;
          if (msg.sender_id === SUPERADMIN_ID) return;
          markUserOnline(selected.participantId);
          markFresh(msg.id);
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          setIsTyping(false);
          supabase
            .from("support_messages")
            .update({ is_read: true })
            .eq("id", msg.id)
            .then(() => fetchCount());
          setConversations((prev) =>
            prev
              .map((c) => (c.id === selectedRef.current?.id ? { ...c, lastMessage: msg, unread: 0 } : c))
              .sort(byLastMessage),
          );
        },
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "support_messages" }, (payload) => {
        const updated = payload.new;
        if (updated.conversation_id !== selectedRef.current?.id) return;
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, is_read: updated.is_read } : m)));
      })
      .subscribe();

    return () => {
      clearTimeout(refSync);
      clearInterval(pingInterval);
      supabase.removeChannel(msgChannel);
      convChannelRef.current = null;
      setIsTyping(false);
      clearTimeout(typingTimeoutRef.current);
      setActiveConversationId(null);
    };
  }, [selected?.id, setActiveConversationId, selected?.participantId, fetchCount]);

  const handleInputChange = useCallback((e) => {
    let val = e.target.value;
    // Auto-capitalise : première lettre et lettre après ". " ou "."
    if (val.length === 1) {
      val = val.charAt(0).toUpperCase() + val.slice(1);
    } else if (val.length > 1) {
      val = val.replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix, letter) => prefix + letter.toUpperCase());
    }
    setInput(val);
    // Pas de broadcast typing côté admin pour ne pas polluer l'app user
  }, []);

  // Entrée envoie, Maj+Entrée ajoute une ligne (sauf pendant une composition IME)
  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  }

  const unreadTotal = conversations.filter((c) => c.unread > 0).length;
  const isPriority = (c) => !!actorInfo[c.participantId]?.priority;
  const priorityUnread = conversations.filter((c) => isPriority(c) && c.unread > 0).length;
  // Non lues des comptes prioritaires d'abord, puis l'ordre habituel (dernier message)
  const pending = (c) => (isPriority(c) && c.unread > 0 ? 0 : 1);
  const query = search.trim().toLowerCase();
  const visible = conversations
    .filter(
      (c) =>
        (filter === "all" ||
          c.id === selected?.id ||
          (filter === "unread" && c.unread > 0) ||
          (filter === "priority" && isPriority(c))) &&
        (!query ||
          [actorInfo[c.participantId]?.name, c.lastMessage?.content].some((v) => v?.toLowerCase().includes(query))),
    )
    .sort((a, b) => pending(a) - pending(b) || byLastMessage(a, b));
  const filterCount = { unread: unreadTotal, priority: priorityUnread };

  const selectedInfo = selected?.participantId ? actorInfo[selected.participantId] : null;
  const selectedOnline = !!(selected?.participantId && onlineUsers[selected.participantId]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-[calc(100dvh-7rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs">
        {/* ─── Liste des conversations ─── */}
        <aside
          className={cn(
            "w-full shrink-0 flex-col border-border/60 md:flex md:w-80 md:border-r lg:w-96",
            selected ? "hidden" : "flex",
          )}
          aria-label="Conversations"
        >
          <div className="flex flex-col gap-3 px-4 pt-5 pb-3">
            <div className="flex items-baseline justify-between px-1">
              <h1 className="font-semibold text-2xl tracking-[-0.02em]">Messages</h1>
              {unreadTotal > 0 && (
                <span className="text-muted-foreground text-sm">
                  {unreadTotal} non lue{unreadTotal > 1 ? "s" : ""}
                </span>
              )}
            </div>
            <SearchField value={search} onChange={setSearch} placeholder="Rechercher" />
            <Segmented
              label="Filtre"
              value={filter}
              onChange={setFilter}
              options={FILTERS.map((f) => ({ ...f, count: filterCount[f.key] || null }))}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {!loaded ? (
              <ul className="flex flex-col gap-1 px-1" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <li key={i} className="flex items-center gap-3 px-2 py-2.5">
                    <span className="size-11 animate-pulse rounded-full bg-muted" />
                    <span className="flex flex-1 flex-col gap-2">
                      <span className="h-3.5 w-2/5 animate-pulse rounded-full bg-muted" />
                      <span className="h-3 w-4/5 animate-pulse rounded-full bg-muted" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : visible.length === 0 ? (
              <p className="px-6 py-16 text-center text-muted-foreground text-sm">
                {query
                  ? "Aucune conversation ne correspond."
                  : filter === "unread"
                    ? "Tout est lu."
                    : filter === "priority"
                      ? "Aucune conversation d'une entreprise Standard+ ou Premium."
                      : "Aucune conversation pour l'instant."}
              </p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {visible.map((conv) => (
                  <ConversationRow
                    key={conv.id}
                    conv={conv}
                    info={actorInfo[conv.participantId]}
                    active={selected?.id === conv.id}
                    online={!!(conv.participantId && onlineUsers[conv.participantId])}
                    onSelect={selectConversation}
                  />
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* ─── Conversation ─── */}
        <section
          className={cn("relative min-w-0 flex-1 flex-col", selected ? "flex" : "hidden md:flex")}
          aria-label="Conversation"
        >
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-muted">
                <MessageSquare className="size-6 text-muted-foreground" aria-hidden="true" />
              </span>
              <p className="font-medium">Aucune conversation sélectionnée</p>
              <p className="max-w-xs text-muted-foreground text-sm">
                Choisissez une conversation pour lire les messages et répondre.
              </p>
            </div>
          ) : (
            <>
              {/* En-tête translucide : le fil défile dessous */}
              <header className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 border-border/50 border-b bg-card/75 px-3 py-2.5 backdrop-blur-xl backdrop-saturate-150 md:px-5">
                <button
                  type="button"
                  onClick={closeConversation}
                  className="-ml-1 flex items-center rounded-full p-1.5 text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60 md:hidden"
                  aria-label="Retour aux conversations"
                >
                  <ChevronLeft className="size-6" />
                </button>
                <Avatar info={selectedInfo} online={selectedOnline} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[0.9375rem] leading-tight">
                    {selected.participantId ? (selectedInfo?.name ?? "…") : "Conversation"}
                  </p>
                  <p
                    className={cn(
                      "text-xs",
                      selectedOnline ? "text-green-600 dark:text-green-500" : "text-muted-foreground",
                    )}
                  >
                    {selectedOnline ? "En ligne" : KIND_LABEL[selectedInfo?.kind ?? "unknown"]}
                  </p>
                </div>
                {selectedInfo?.kind === "candidate" && (
                  <Link
                    href={`/profile/${selected.participantId}`}
                    target="_blank"
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-primary text-sm outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60"
                  >
                    Profil
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
              </header>

              <div
                ref={messagesContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
                }}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-20 pb-4 md:px-6"
                aria-live="polite"
              >
                {loadingThread ? (
                  <div className="flex flex-col gap-3 pt-4" aria-hidden="true">
                    {["w-1/2", "ml-auto w-2/5", "w-3/5", "ml-auto w-1/3"].map((w) => (
                      <span key={w} className={cn("h-9 animate-pulse rounded-[1.15rem] bg-muted", w)} />
                    ))}
                  </div>
                ) : messages.length === 0 ? (
                  <p className="py-16 text-center text-muted-foreground text-sm">
                    Pas encore de message. Écrivez le premier.
                  </p>
                ) : (
                  <MessageThread messages={messages} isTyping={isTyping} freshIds={freshIds} />
                )}
              </div>

              {!canReply ? (
                <p className="shrink-0 border-border/50 border-t bg-card px-5 py-3.5 text-center text-muted-foreground text-sm">
                  Lecture seule : le droit « Modifier » sur la messagerie support permet de répondre.
                </p>
              ) : (
                <form
                  onSubmit={sendMessage}
                  className="flex shrink-0 items-end gap-2 border-border/50 border-t bg-card px-3 py-3 md:px-5"
                >
                  <label className="flex min-w-0 flex-1 items-end rounded-[1.25rem] border border-border/70 bg-background px-4 py-2 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                    <span className="sr-only">Votre réponse</span>
                    <textarea
                      ref={inputRef}
                      value={input}
                      onChange={handleInputChange}
                      onKeyDown={handleKeyDown}
                      rows={1}
                      placeholder="Message"
                      className="field-sizing-content max-h-40 min-h-6 w-full resize-none bg-transparent text-[0.9375rem] leading-6 outline-none placeholder:text-muted-foreground"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={!input.trim() || sending}
                    aria-label="Envoyer"
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none transition-[transform,opacity] focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-90 disabled:opacity-30"
                  >
                    <ArrowUp className="size-5" strokeWidth={2.5} />
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </MotionConfig>
  );
}
