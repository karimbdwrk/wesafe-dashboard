"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

import {
  Bell,
  BellOff,
  Briefcase,
  Check,
  CheckCheck,
  CreditCard,
  FileCheck,
  FileSignature,
  GraduationCap,
  type LucideIcon,
  MessageCircle,
  X,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Dialog as SheetPrimitive } from "radix-ui";
import { toast } from "sonner";

import { spring } from "@/components/landing/motion/springs";
import { goLinkPath, notificationPath } from "@/lib/go-links";
import { supabase } from "@/lib/supabase/supabaseClient";
import { detectUserRole, type UserRole } from "@/lib/supabase/user-role";
import { cn } from "@/lib/utils";

type Notification = {
  id: string;
  title: string;
  body: string;
  type: string;
  is_read: boolean;
  created_at: string;
  actor_id: string | null;
  entity_type: string | null;
  entity_id?: string | null;
  metadata: Record<string, string> | null;
};

type Accent = "tint" | "success" | "danger" | "warning" | "info" | "muted";

const ACCENT: Record<Accent, string> = {
  tint: "bg-primary/12 text-primary",
  success: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  danger: "bg-red-500/12 text-red-600 dark:text-red-400",
  warning: "bg-amber-500/14 text-amber-600 dark:text-amber-400",
  info: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  muted: "bg-muted text-muted-foreground",
};

/** Icône et couleur selon le type (miroir de getNotificationVisual, wesafe-app/app/notifications.jsx). */
function visualFor(n: Notification): { icon: LucideIcon; accent: Accent } {
  const type = n.type || "";
  const entity = n.entity_type || "";
  const status = n.metadata?.status;
  if (type === "application_selected" || type === "mission_confirmed") return { icon: Briefcase, accent: "success" };
  if (type === "application_rejected") return { icon: Briefcase, accent: "danger" };
  if (type.startsWith("contract_")) return { icon: FileSignature, accent: "warning" };
  if (["message", "new_message", "support_message", "training_booking_message"].includes(type) || entity === "message")
    return { icon: MessageCircle, accent: "info" };
  if (["document_status_update", "kbis_status_update", "document_created"].includes(type))
    return { icon: FileCheck, accent: status === "rejected" ? "danger" : "success" };
  // Relance d'un dossier d'inscription incomplet
  if (type === "onboarding_reminder") return { icon: FileCheck, accent: "warning" };
  if (["trainer_invitation", "training_booking_created", "trainer_job_application"].includes(type))
    return { icon: GraduationCap, accent: "tint" };
  if (type === "training_booking_update" || type === "trainer_job_application_update") {
    if (status === "confirmed" || status === "selected") return { icon: GraduationCap, accent: "success" };
    if (status === "rejected") return { icon: GraduationCap, accent: "danger" };
    return { icon: GraduationCap, accent: "muted" };
  }
  if (
    [
      "training_document_review",
      "trainer_category_review",
      "training_center_review",
      "training_document_expiring",
    ].includes(type)
  ) {
    if (type === "training_document_expiring" || status === "expired")
      return { icon: GraduationCap, accent: "warning" };
    if (status === "rejected" || status === "suspended") return { icon: GraduationCap, accent: "danger" };
    return { icon: GraduationCap, accent: "success" };
  }
  if (type.startsWith("training_") || entity.startsWith("training_") || entity.startsWith("trainer_"))
    return { icon: GraduationCap, accent: "tint" };
  if (type.includes("payment") || type.includes("credit")) return { icon: CreditCard, accent: "tint" };
  if (type.startsWith("application") || type === "job_offer" || entity === "application" || entity === "job")
    return { icon: Briefcase, accent: "tint" };
  return { icon: Bell, accent: "muted" };
}

const CENTER_ROUTES: Record<string, string> = {
  training_center_document: "/dashboard/centre/documents",
  training_center: "/dashboard/centre/profil",
  training_booking: "/dashboard/centre/reservations",
  training_booking_message: "/dashboard/centre/reservations",
  trainer_job_application: "/dashboard/centre/recrutement",
  trainer_invitation: "/dashboard/centre/formateurs",
};

/** Fiche back-office d'un compte, selon metadata.account_type des notifications de documents. */
const ACCOUNT_PAGES: Record<string, string> = {
  candidate: "/dashboard/candidats",
  company: "/dashboard/entreprises",
  center: "/dashboard/formation/centres",
  trainer: "/dashboard/formation/formateurs",
};

const TRAINING_REVIEW_ENTITIES = new Set([
  "training_center_document",
  "trainer_document",
  "trainer_category",
  "training_center",
]);

/** Page du site liée à une notification, selon le rôle (null : notification purement informative). */
function routeFor(n: Notification, role: UserRole | null): string | null {
  const type = n.type || "";
  const entity = n.entity_type || "";
  // Relance d'un dossier incomplet : page où compléter (profil ou documents)
  if (type === "onboarding_reminder" && role)
    return goLinkPath([n.metadata?.go === "documents" ? "documents" : "profil"], role);
  if (role === "candidate") {
    // Message d'un recruteur : la conversation s'ouvre avec la candidature
    if ((entity === "message" || ["message", "new_message"].includes(type)) && n.entity_id)
      return `/dashboard/candidat/candidatures/${encodeURIComponent(n.entity_id)}?chat=1`;
    return notificationPath(n, role);
  }
  if (role === "center") {
    if (CENTER_ROUTES[entity]) return CENTER_ROUTES[entity];
    if (type.includes("payment") || type.includes("subscription")) return "/dashboard/abonnement-centre";
    return null;
  }
  if (role === "admin" || role === "super_admin") {
    // Document à vérifier (triggers en base) : fiche du compte ; documents pro de l'app : metadata.user_id
    if (type === "document_created") {
      const meta = n.metadata ?? {};
      const accountId = meta.account_id ?? meta.user_id;
      if (accountId)
        return `${ACCOUNT_PAGES[meta.account_type] ?? ACCOUNT_PAGES.candidate}?id=${encodeURIComponent(accountId)}`;
    }
    // Documents envoyés depuis l'app / le site : id du centre ou du formateur dans entity_id
    if (type === "document_created" && n.entity_id && (entity === "trainer" || entity === "training_center"))
      return `${ACCOUNT_PAGES[entity === "trainer" ? "trainer" : "center"]}?id=${encodeURIComponent(n.entity_id)}`;
    if (entity.startsWith("trainer")) return "/dashboard/formation/formateurs?filtre=en-attente";
    if (TRAINING_REVIEW_ENTITIES.has(entity) || type === "training_center_created")
      return "/dashboard/formation/centres?filtre=en-attente";
    if (role === "super_admin" && type === "support_message") return "/dashboard/messages";
    return null;
  }
  if (role === "company") {
    if (["message", "new_message"].includes(type) || entity === "message") return "/dashboard/messagerie";
    if (type === "kbis_status_update" || type === "document_status_update") return "/dashboard/company/documents";
    if (type.includes("payment") || type.includes("credit")) return "/dashboard/billing";
    if (type.startsWith("application") || type.startsWith("contract_") || entity === "application")
      return "/dashboard/my-applications";
    if (type === "job_offer" || entity === "job") return "/dashboard/my-jobs";
  }
  return null;
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "À l'instant";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} j`;
  return new Date(dateStr).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Aujourd'hui, Hier, Cette semaine, Plus ancien (comme dans l'app). */
function groupByPeriod(items: Notification[]) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const yesterday = today - 86_400_000;
  const weekAgo = today - 6 * 86_400_000;
  const groups = [
    { key: "today", title: "Aujourd'hui", items: [] as Notification[] },
    { key: "yesterday", title: "Hier", items: [] as Notification[] },
    { key: "week", title: "Cette semaine", items: [] as Notification[] },
    { key: "older", title: "Plus ancien", items: [] as Notification[] },
  ];
  for (const n of items) {
    const t = new Date(n.created_at).getTime();
    groups[t >= today ? 0 : t >= yesterday ? 1 : t >= weekAgo ? 2 : 3].items.push(n);
  }
  return groups.filter((g) => g.items.length > 0);
}

export function NotificationsDrawer() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [actorNames, setActorNames] = useState<Record<string, string>>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  // Les admins voient les messages de support dans la messagerie, pas ici
  const isAdmin = role === "admin" || role === "super_admin";

  const loadActors = useCallback(async (items: Notification[]) => {
    const ids = [...new Set(items.map((n) => n.actor_id).filter(Boolean))] as string[];
    if (ids.length === 0) return;
    const [{ data: profiles }, { data: companies }] = await Promise.all([
      supabase.from("profiles").select("id, firstname, lastname").in("id", ids),
      supabase.from("companies").select("id, name").in("id", ids),
    ]);
    setActorNames((prev) => {
      const map = { ...prev };
      for (const p of profiles ?? []) map[p.id] = `${p.firstname || ""} ${p.lastname || ""}`.trim() || "Candidat";
      for (const c of companies ?? []) map[c.id] = c.name || "Entreprise";
      return map;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user || cancelled) return;
      const detected = await detectUserRole(user.id);
      const r = detected === "deleted" ? null : detected;
      if (cancelled) return;
      setUserId(user.id);
      setRole(r);

      let query = supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (r === "admin" || r === "super_admin") query = query.neq("type", "support_message");
      const { data, error } = await query;
      if (cancelled) return;
      if (error) {
        console.error("[NotificationsDrawer] Erreur:", error.message);
        setNotifications([]);
        return;
      }
      const items = (data as Notification[]) ?? [];
      setNotifications(items);
      loadActors(items);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadActors]);

  // Nouvelles notifications en direct
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications-drawer-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as Notification;
          if (isAdmin && n.type === "support_message") return;
          setNotifications((prev) => (prev?.some((x) => x.id === n.id) ? prev : [n, ...(prev ?? [])]));
          loadActors([n]);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, isAdmin, loadActors]);

  const unreadCount = (notifications ?? []).filter((n) => !n.is_read).length;
  const visible = useMemo(
    () => (notifications ?? []).filter((n) => filter === "all" || !n.is_read),
    [notifications, filter],
  );
  const groups = useMemo(() => groupByPeriod(visible), [visible]);

  async function markAsRead(id: string) {
    // Optimiste : le point disparaît tout de suite
    setNotifications((prev) => prev?.map((n) => (n.id === id ? { ...n, is_read: true } : n)) ?? prev);
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      setNotifications((prev) => prev?.map((n) => (n.id === id ? { ...n, is_read: false } : n)) ?? prev);
      toast.error("Impossible de marquer la notification comme lue.");
    }
  }

  async function markAllAsRead() {
    if (!userId || unreadCount === 0) return;
    const unreadIds = new Set((notifications ?? []).filter((n) => !n.is_read).map((n) => n.id));
    setNotifications((prev) => prev?.map((n) => ({ ...n, is_read: true })) ?? prev);
    let query = supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("recipient_id", userId)
      .eq("is_read", false);
    if (isAdmin) query = query.neq("type", "support_message");
    const { error } = await query;
    if (error) {
      setNotifications((prev) => prev?.map((n) => (unreadIds.has(n.id) ? { ...n, is_read: false } : n)) ?? prev);
      toast.error("Impossible de tout marquer comme lu. Réessayez.");
    }
  }

  function openNotification(n: Notification) {
    if (!n.is_read) markAsRead(n.id);
    const href = routeFor(n, role);
    if (href) {
      setOpen(false);
      router.push(href);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <SheetPrimitive.Root open={open} onOpenChange={setOpen}>
        <SheetPrimitive.Trigger
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lues` : "Notifications"}
          className="relative inline-flex size-9 items-center justify-center rounded-full text-foreground/80 outline-none transition-[background-color,color,transform] duration-100 [-webkit-tap-highlight-color:transparent] hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.92] active:bg-foreground/10 data-[state=open]:bg-foreground/[0.06] motion-reduce:active:scale-100"
        >
          <Bell className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          <AnimatePresence initial={false}>
            {unreadCount > 0 && (
              <motion.span
                key="badge"
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={spring.snappy}
                className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 font-semibold text-[10px] text-primary-foreground tabular-nums leading-none ring-2 ring-background"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </motion.span>
            )}
          </AnimatePresence>
        </SheetPrimitive.Trigger>

        <SheetPrimitive.Portal>
          <SheetPrimitive.Overlay className="data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/25 data-[state=closed]:animate-out data-[state=open]:animate-in dark:bg-black/50" />
          <SheetPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-2 right-2 z-50 flex w-[calc(100%-1rem)] flex-col overflow-hidden rounded-[28px] border border-border/60 bg-background shadow-[0_32px_80px_-24px_rgb(0_0_0/0.35)] outline-none duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:duration-300 sm:w-[25rem] motion-reduce:data-[state=closed]:slide-out-to-right-0 motion-reduce:data-[state=open]:slide-in-from-right-0"
          >
            {/* En-tête */}
            <div className="shrink-0 px-5 pt-5 pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <SheetPrimitive.Title className="font-semibold text-[1.375rem] text-foreground tracking-[-0.02em]">
                    Notifications
                  </SheetPrimitive.Title>
                  <p className="mt-0.5 text-[0.8125rem] text-muted-foreground" aria-live="polite">
                    {notifications === null
                      ? "Chargement…"
                      : unreadCount > 0
                        ? `${unreadCount} non lue${unreadCount > 1 ? "s" : ""}`
                        : "Tout est lu"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <AnimatePresence initial={false}>
                    {unreadCount > 0 && (
                      <motion.button
                        key="read-all"
                        type="button"
                        onClick={markAllAsRead}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={spring.snappy}
                        whileTap={{ scale: 0.95 }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/10 px-3 font-semibold text-[0.8125rem] text-primary outline-none transition-colors [-webkit-tap-highlight-color:transparent] hover:bg-primary/15 focus-visible:ring-[3px] focus-visible:ring-ring/40"
                      >
                        <CheckCheck className="size-3.5" aria-hidden="true" />
                        Tout lire
                      </motion.button>
                    )}
                  </AnimatePresence>
                  <SheetPrimitive.Close
                    aria-label="Fermer"
                    className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </SheetPrimitive.Close>
                </div>
              </div>

              <FilterControl value={filter} onChange={setFilter} unread={unreadCount} />
            </div>

            {/* Liste */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
              {notifications === null ? (
                <ListSkeleton />
              ) : groups.length === 0 ? (
                <EmptyState unreadOnly={filter === "unread" && notifications.length > 0} />
              ) : (
                groups.map((g) => (
                  <section key={g.key} aria-labelledby={`notif-${g.key}`} className="mt-3 first:mt-1">
                    <h3
                      id={`notif-${g.key}`}
                      className="sticky top-0 z-10 bg-background/85 px-2 py-1.5 backdrop-blur-md font-semibold text-[0.75rem] text-muted-foreground"
                    >
                      {g.title}
                    </h3>
                    <ul className="flex flex-col gap-0.5">
                      <AnimatePresence initial={false} mode="popLayout">
                        {g.items.map((n) => (
                          <motion.li
                            key={n.id}
                            layout="position"
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={spring.ui}
                          >
                            <NotificationRow
                              n={n}
                              actor={n.actor_id ? actorNames[n.actor_id] : undefined}
                              linked={Boolean(routeFor(n, role))}
                              onOpen={() => openNotification(n)}
                              onMarkRead={() => markAsRead(n.id)}
                            />
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </section>
                ))
              )}
            </div>
          </SheetPrimitive.Content>
        </SheetPrimitive.Portal>
      </SheetPrimitive.Root>
    </MotionConfig>
  );
}

/* ─── Filtre Toutes / Non lues : pastille qui glisse ─── */

function FilterControl({
  value,
  onChange,
  unread,
}: {
  value: "all" | "unread";
  onChange: (v: "all" | "unread") => void;
  unread: number;
}) {
  const options = [
    { key: "all" as const, label: "Toutes" },
    { key: "unread" as const, label: unread > 0 ? `Non lues (${unread})` : "Non lues" },
  ];
  return (
    <div
      {...{ role: "radiogroup", "aria-label": "Filtrer les notifications" }}
      className="mt-4 grid grid-cols-2 rounded-full bg-muted p-0.5"
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            {...{ role: "radio", "aria-checked": active }}
            onClick={() => onChange(o.key)}
            className={cn(
              "relative h-8 rounded-full font-semibold text-[0.8125rem] outline-none transition-colors [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId="notif-filter"
                transition={spring.ui}
                className="absolute inset-0 rounded-full bg-background shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-input"
              />
            )}
            <span className="relative tabular-nums">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── Ligne de notification ─── */

function NotificationRow({
  n,
  actor,
  linked,
  onOpen,
  onMarkRead,
}: {
  n: Notification;
  actor?: string;
  linked: boolean;
  onOpen: () => void;
  onMarkRead: () => void;
}) {
  const { icon: Icon, accent } = visualFor(n);
  const unread = !n.is_read;
  const interactive = linked || unread;

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onOpen}
        disabled={!interactive}
        className={cn(
          "flex w-full gap-3 rounded-2xl px-2.5 py-3 text-left outline-none transition-colors [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-default",
          interactive && "hover:bg-foreground/[0.04] active:bg-foreground/[0.07]",
        )}
      >
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", ACCENT[accent])}>
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "line-clamp-2 text-[0.875rem] leading-snug",
                unread ? "font-semibold text-foreground" : "font-medium text-foreground/80",
              )}
            >
              {n.title}
            </span>
            <time
              dateTime={n.created_at}
              className="shrink-0 text-[0.75rem] text-muted-foreground tabular-nums"
              title={new Date(n.created_at).toLocaleString("fr-FR")}
            >
              {timeAgo(n.created_at)}
            </time>
          </span>
          {actor && (
            <span className="mt-0.5 block truncate font-medium text-[0.8125rem] text-foreground/80">{actor}</span>
          )}
          {n.body && (
            <span className="mt-0.5 line-clamp-2 block text-[0.8125rem] text-muted-foreground leading-relaxed">
              {n.body}
            </span>
          )}
          {unread && <span className="sr-only">Non lue.</span>}
        </span>
        <span className="flex w-2 shrink-0 justify-center pt-1.5" aria-hidden="true">
          <AnimatePresence initial={false}>
            {unread && (
              <motion.span
                key="dot"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={spring.snappy}
                className="size-2 rounded-full bg-primary"
              />
            )}
          </AnimatePresence>
        </span>
      </button>

      {/* Marquer comme lu sans ouvrir la page liée (survol ou clavier) */}
      {unread && linked && (
        <button
          type="button"
          onClick={onMarkRead}
          aria-label="Marquer comme lue"
          title="Marquer comme lue"
          className="absolute right-2 bottom-2.5 inline-flex size-7 items-center justify-center rounded-full bg-background text-muted-foreground opacity-0 shadow-[0_1px_3px_rgb(0_0_0/0.12)] outline-none transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 group-hover:opacity-100 [@media(hover:none)]:hidden"
        >
          <Check className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function EmptyState({ unreadOnly }: { unreadOnly: boolean }) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted">
        {unreadOnly ? (
          <CheckCheck className="size-5 text-muted-foreground" aria-hidden="true" />
        ) : (
          <BellOff className="size-5 text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      <p className="mt-4 font-semibold text-[0.9375rem] text-foreground">
        {unreadOnly ? "Vous êtes à jour" : "Aucune notification"}
      </p>
      <p className="mt-1 text-[0.8125rem] text-muted-foreground">
        {unreadOnly
          ? "Toutes vos notifications sont lues."
          : "Elles apparaîtront ici dès qu'il se passe quelque chose."}
      </p>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="animate-pulse space-y-1 pt-2" aria-hidden="true">
      {["a", "b", "c", "d", "e"].map((k) => (
        <div key={k} className="flex gap-3 px-2.5 py-3">
          <div className="size-9 shrink-0 rounded-full bg-muted" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3 w-3/4 rounded-full bg-muted" />
            <div className="h-3 w-1/2 rounded-full bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}
