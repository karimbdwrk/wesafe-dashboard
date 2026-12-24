"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { ArrowDown, ArrowUp, MessageCircle, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Dialog as SheetPrimitive } from "radix-ui";

import { spring } from "@/components/landing/motion/springs";
import { cn } from "@/lib/utils";

/*
 * Conversation façon Messages, partagée par la messagerie des candidatures
 * (entreprise ↔ candidat, table messages) et celle des réservations
 * (centre ↔ inscrit, table training_booking_messages).
 * Le composant n'affiche que des messages normalisés :
 *   { id, sender_id, text, created_at, is_read, pending }
 * La logique (chargement, temps réel, envoi) reste chez l'appelant.
 */

/** Deux messages du même auteur à moins de 5 min forment un groupe (une seule heure, une seule « queue »). */
const GROUP_GAP_MS = 5 * 60 * 1000;

const time = (iso) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function dayLabel(iso) {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const diff = Math.round((start.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Hier";
  const sameYear = d.getFullYear() === start.getFullYear();
  return d.toLocaleDateString("fr-FR", {
    weekday: diff < 7 ? "long" : undefined,
    day: "numeric",
    month: "long",
    year: sameYear ? undefined : "numeric",
  });
}

const dayKey = (iso) => new Date(iso).toDateString();

/** Ajoute à chaque message sa position dans le fil (séparateur de jour, début/fin de groupe). */
function layoutMessages(messages) {
  return messages.map((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const t = new Date(m.created_at).getTime();
    const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
    const joinsPrev =
      !newDay && prev?.sender_id === m.sender_id && t - new Date(prev.created_at).getTime() < GROUP_GAP_MS;
    const joinsNext =
      next &&
      dayKey(next.created_at) === dayKey(m.created_at) &&
      next.sender_id === m.sender_id &&
      new Date(next.created_at).getTime() - t < GROUP_GAP_MS;
    return { ...m, newDay, first: !joinsPrev, last: !joinsNext };
  });
}

export function initialsOf(name = "") {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "?"
  );
}

/**
 * @param {object} props
 * @param {boolean} props.open
 * @param {(open: boolean) => void} props.onOpenChange
 * @param {string} props.title         Nom de l'interlocuteur
 * @param {string} [props.subtitle]    Contexte (offre, formation…)
 * @param {string} [props.avatarUrl]
 * @param {Array} props.messages       Messages normalisés, du plus ancien au plus récent
 * @param {string} props.meId
 * @param {boolean} [props.loading]
 * @param {boolean} [props.typing]     L'interlocuteur écrit
 * @param {string} props.draft
 * @param {(value: string) => void} props.onDraftChange
 * @param {() => void} props.onSend
 * @param {boolean} [props.canWrite]
 * @param {React.ReactNode} [props.lockedNote]  Affiché à la place de la saisie
 * @param {number} [props.maxLength]
 * @param {React.ReactNode} [props.emptyHint]
 * @param {boolean} [props.inline]  Dans la page (volet d'une vue liste + conversation) plutôt qu'en panneau
 */
export function ChatSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  avatarUrl,
  messages,
  meId,
  loading = false,
  typing = false,
  draft,
  onDraftChange,
  onSend,
  canWrite = true,
  lockedNote,
  maxLength,
  emptyHint,
  inline = false,
}) {
  const footer = canWrite ? (
    <Composer value={draft} onChange={onDraftChange} onSend={onSend} maxLength={maxLength} autoFocus={open} />
  ) : (
    <div className="shrink-0 border-border/60 border-t bg-muted/40 px-5 py-4 text-center text-[0.8125rem] text-muted-foreground leading-relaxed">
      {lockedNote}
    </div>
  );
  if (inline) {
    return (
      <MotionConfig reducedMotion="user">
        <section aria-label={`Conversation avec ${title}`} className="flex h-full min-h-0 flex-col">
          <Header title={title} subtitle={subtitle} avatarUrl={avatarUrl} onClose={() => onOpenChange?.(false)} />
          <Thread messages={messages} meId={meId} loading={loading} typing={typing} emptyHint={emptyHint} />
          {footer}
        </section>
      </MotionConfig>
    );
  }
  return (
    <MotionConfig reducedMotion="user">
      <SheetPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <SheetPrimitive.Portal>
          <SheetPrimitive.Overlay className="data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/25 data-[state=closed]:animate-out data-[state=open]:animate-in dark:bg-black/50" />
          <SheetPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-2 right-2 z-50 flex w-[calc(100%-1rem)] flex-col overflow-hidden rounded-[28px] border border-border/60 bg-background shadow-[0_32px_80px_-24px_rgb(0_0_0/0.35)] outline-none duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:duration-300 sm:w-[28rem] motion-reduce:data-[state=closed]:slide-out-to-right-0 motion-reduce:data-[state=open]:slide-in-from-right-0"
          >
            <Header title={title} subtitle={subtitle} avatarUrl={avatarUrl} />
            <Thread messages={messages} meId={meId} loading={loading} typing={typing} emptyHint={emptyHint} />
            {footer}
          </SheetPrimitive.Content>
        </SheetPrimitive.Portal>
      </SheetPrimitive.Root>
    </MotionConfig>
  );
}

/* ─── En-tête : interlocuteur et contexte ─── */

/** `onClose` : en-tête d'une conversation dans la page (hors panneau Radix). */
function Header({ title, subtitle, avatarUrl, onClose }) {
  const closeClass =
    "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70";
  return (
    <div className="relative z-10 flex shrink-0 items-center gap-3 border-border/60 border-b px-4 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-[0.875rem] text-primary">
        {avatarUrl ? (
          // biome-ignore lint/performance/noImgElement: avatar hébergé sur Supabase Storage
          <img src={avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          initialsOf(title)
        )}
      </span>
      <div className="min-w-0 flex-1">
        {onClose ? (
          <h2 className="truncate font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{title}</h2>
        ) : (
          <SheetPrimitive.Title className="truncate font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">
            {title}
          </SheetPrimitive.Title>
        )}
        {subtitle && <p className="truncate text-[0.8125rem] text-muted-foreground">{subtitle}</p>}
      </div>
      {onClose ? (
        <button type="button" aria-label="Fermer la conversation" className={closeClass} onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : (
        <SheetPrimitive.Close aria-label="Fermer la conversation" className={closeClass}>
          <X className="size-4" aria-hidden="true" />
        </SheetPrimitive.Close>
      )}
    </div>
  );
}

/* ─── Fil de messages ─── */

function Thread({ messages, meId, loading, typing, emptyHint }) {
  const scrollRef = useRef(null);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const countRef = useRef(0);
  const firstPaint = useRef(true);
  const items = layoutMessages(messages);
  // Dernier message envoyé par moi : c'est lui qui porte « Lu » / « Envoyé »
  const lastMineId = [...messages].reverse().find((m) => m.sender_id === meId)?.id;

  const scrollToEnd = (smooth) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };

  // Arrivée de messages : on suit le bas si on y était (ou si c'est le mien), sinon on le signale
  // biome-ignore lint/correctness/useExhaustiveDependencies: réagit au nombre de messages et à la saisie
  useLayoutEffect(() => {
    const added = messages.length - countRef.current;
    countRef.current = messages.length;
    if (firstPaint.current && messages.length > 0) {
      firstPaint.current = false;
      scrollToEnd(false);
      return;
    }
    const mine = messages.at(-1)?.sender_id === meId;
    if (atBottom || mine) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scrollToEnd(!reduce);
      setUnseen(0);
    } else if (added > 0) {
      setUnseen((n) => n + added);
    }
  }, [messages.length, typing]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    setAtBottom(near);
    if (near) setUnseen(0);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-contain px-4 pt-4 pb-3"
        role="log"
        aria-live="polite"
        aria-label="Messages"
      >
        {loading ? (
          <ThreadSkeleton />
        ) : items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <MessageCircle className="size-5 text-muted-foreground" aria-hidden="true" />
            </span>
            <p className="mt-4 font-semibold text-[0.9375rem] text-foreground">Aucun message</p>
            {emptyHint && <p className="mt-1 text-[0.8125rem] text-muted-foreground leading-relaxed">{emptyHint}</p>}
          </div>
        ) : (
          <ol className="flex flex-col">
            {items.map((m) => (
              <Bubble key={m.id} m={m} mine={m.sender_id === meId} receipt={m.id === lastMineId} />
            ))}
            <AnimatePresence>{typing && <TypingBubble key="typing" />}</AnimatePresence>
          </ol>
        )}
      </div>

      {/* Nouveaux messages arrivés pendant la lecture plus haut */}
      <AnimatePresence>
        {!atBottom && (
          <motion.button
            key="to-bottom"
            type="button"
            onClick={() => scrollToEnd(true)}
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={spring.snappy}
            className={cn(
              "-translate-x-1/2 absolute bottom-3 left-1/2 inline-flex h-8 items-center gap-1.5 rounded-full border border-border/60 bg-background px-3 font-semibold text-[0.75rem] shadow-[0_8px_24px_-8px_rgb(0_0_0/0.3)] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
              unseen > 0 ? "text-primary" : "text-foreground",
            )}
          >
            <ArrowDown className="size-3.5" aria-hidden="true" />
            {unseen > 0
              ? `${unseen} nouveau${unseen > 1 ? "x" : ""} message${unseen > 1 ? "s" : ""}`
              : "Derniers messages"}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

function Bubble({ m, mine, receipt }) {
  return (
    <li className={cn("flex flex-col", m.first && !m.newDay && "mt-3", !m.first && "mt-0.5")}>
      {m.newDay && (
        <p className="my-3 text-center font-semibold text-[0.6875rem] text-muted-foreground first:mt-0">
          {dayLabel(m.created_at)}
        </p>
      )}
      <motion.div
        // Le message naît du côté de son auteur (bas droit pour moi, bas gauche pour l'autre)
        initial={{ opacity: 0, y: 8, scale: 0.96 }}
        animate={{ opacity: m.pending ? 0.7 : 1, y: 0, scale: 1 }}
        transition={spring.ui}
        style={{ transformOrigin: mine ? "bottom right" : "bottom left" }}
        className={cn(
          "max-w-[78%] whitespace-pre-wrap break-words px-3.5 py-2 text-[0.9375rem] leading-snug",
          mine ? "self-end bg-primary text-primary-foreground" : "self-start bg-muted text-foreground",
          // Coins : arrondis partout, sauf côté auteur au sein d'un groupe (queue sur le dernier)
          "rounded-[20px]",
          mine && !m.first && "rounded-tr-md",
          mine && !m.last && "rounded-br-md",
          !mine && !m.first && "rounded-tl-md",
          !mine && !m.last && "rounded-bl-md",
        )}
      >
        {m.text}
      </motion.div>
      {m.last && (
        <p
          className={cn(
            "mt-1 px-1 text-[0.6875rem] text-muted-foreground tabular-nums",
            mine ? "self-end" : "self-start",
          )}
        >
          <time dateTime={m.created_at}>{time(m.created_at)}</time>
          {mine && receipt && (
            <span className={cn(m.is_read && !m.pending && "font-medium text-primary")}>
              {" · "}
              {m.pending ? "Envoi…" : m.is_read ? "Lu" : "Envoyé"}
            </span>
          )}
        </p>
      )}
    </li>
  );
}

function TypingBubble() {
  return (
    <motion.li
      initial={{ opacity: 0, y: 8, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={spring.snappy}
      style={{ transformOrigin: "bottom left" }}
      className="mt-3 flex w-fit items-center gap-1 rounded-[20px] bg-muted px-4 py-3"
      aria-label="Votre interlocuteur écrit…"
    >
      {[0, 150, 300].map((d) => (
        <span
          key={d}
          className="size-2 animate-bounce rounded-full bg-muted-foreground/50 motion-reduce:animate-none"
          style={{ animationDelay: `${d}ms` }}
        />
      ))}
    </motion.li>
  );
}

function ThreadSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-2 pt-2" aria-hidden="true">
      <div className="h-9 w-2/3 rounded-[20px] bg-muted" />
      <div className="h-9 w-1/2 self-end rounded-[20px] bg-muted" />
      <div className="h-14 w-3/5 rounded-[20px] bg-muted" />
      <div className="h-9 w-2/5 self-end rounded-[20px] bg-muted" />
    </div>
  );
}

/* ─── Saisie : champ qui grandit avec le texte, Entrée pour envoyer ─── */

function Composer({ value, onChange, onSend, maxLength, autoFocus }) {
  const ref = useRef(null);
  const canSend = value.trim().length > 0 && (!maxLength || value.length <= maxLength);
  const nearLimit = maxLength && value.length > maxLength * 0.85;

  // Hauteur ajustée au contenu (jusqu'à ~6 lignes, puis défilement)
  // biome-ignore lint/correctness/useExhaustiveDependencies: recalculée à chaque changement du texte
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) setTimeout(() => ref.current?.focus({ preventScroll: true }), 80);
  }, [autoFocus]);

  const submit = () => {
    if (!canSend) return;
    onSend();
    ref.current?.focus();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="shrink-0 border-border/60 border-t px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-end gap-2 rounded-[22px] border border-input bg-background py-1 pr-1 pl-4 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20 dark:bg-input/30">
        <label htmlFor="chat-composer" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-composer"
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Entrée envoie, Maj+Entrée va à la ligne ; pas pendant une composition (accents, IME)
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Message"
          className="max-h-40 min-h-8 flex-1 resize-none bg-transparent py-1.5 text-[0.9375rem] leading-snug outline-none placeholder:text-muted-foreground/70"
        />
        <motion.button
          type="submit"
          disabled={!canSend}
          aria-label="Envoyer"
          animate={{ scale: canSend ? 1 : 0.85, opacity: canSend ? 1 : 0.4 }}
          whileTap={canSend ? { scale: 0.9 } : undefined}
          transition={spring.snappy}
          className="mb-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-default"
        >
          <ArrowUp className="size-4" strokeWidth={2.5} aria-hidden="true" />
        </motion.button>
      </div>
      {nearLimit && (
        <p
          className={cn(
            "mt-1.5 px-4 text-right text-[0.6875rem] tabular-nums",
            value.length > maxLength ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {value.length} / {maxLength}
        </p>
      )}
    </form>
  );
}
