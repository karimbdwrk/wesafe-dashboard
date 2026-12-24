"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { canMessageCandidates } from "@/lib/company-plans";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { MessagingSheet } from "../../_components/chat/application-chat";
import { PageHeader, PageSkeleton, SearchField, Segmented, useWide } from "../../_components/space-ui";

/*
 * Messagerie du candidat : ses conversations avec les recruteurs (une par
 * candidature, table messages), comme l'onglet Messages de l'app. Le recruteur
 * ouvre la conversation (candidature sélectionnée, formule Standard+ ou Premium) ;
 * le candidat peut ensuite répondre. Candidature refusée : lecture seule.
 */

function when(iso) {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (d >= start) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((start.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 1) return "Hier";
  if (days < 7) return d.toLocaleDateString("fr-FR", { weekday: "long" });
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export default function CandidateMessagesPage() {
  const [me, setMe] = useState(null);
  const [applications, setApplications] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState(null);
  const [open, setOpen] = useState(false);
  const wide = useWide();

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const { data: apps, error } = await supabase
      .from("applications")
      .select("id, candidate_id, current_status, jobs(id, title), companies(id, name, logo_url, subscription_status)")
      .eq("candidate_id", user.id);
    if (error) toast.error("Impossible de charger vos conversations.");
    const list = apps ?? [];
    const ids = list.map((a) => a.id);
    const { data: msgs } = ids.length
      ? await supabase
          .from("messages")
          .select("id, apply_id, sender_id, content, created_at, is_read")
          .in("apply_id", ids)
          .order("created_at", { ascending: false })
      : { data: [] };
    setApplications(list);
    setMessages(msgs ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Nouveaux messages et accusés de lecture en direct (la RLS limite aux conversations du candidat)
  useEffect(() => {
    if (!me) return;
    const channel = supabase
      .channel(`candidate-inbox-${me}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        setMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [payload.new, ...prev]));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (payload) => {
        setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? { ...m, ...payload.new } : m)));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [me]);

  // Une ligne par candidature ayant au moins un message, la plus récente en haut
  const conversations = useMemo(() => {
    if (!applications) return [];
    const byApp = new Map(applications.map((a) => [a.id, a]));
    const map = new Map();
    for (const m of messages) {
      const app = byApp.get(m.apply_id);
      if (!app) continue;
      const c = map.get(m.apply_id) ?? { app, last: m, unread: 0 };
      if (new Date(m.created_at) > new Date(c.last.created_at)) c.last = m;
      if (m.sender_id !== me && !m.is_read) c.unread += 1;
      map.set(m.apply_id, c);
    }
    return [...map.values()].sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));
  }, [applications, messages, me]);

  const unreadTotal = conversations.filter((c) => c.unread > 0).length;
  const q = query.trim().toLowerCase();
  const visible = conversations.filter(
    (c) =>
      // La conversation ouverte reste visible même une fois lue (filtre « Non lues »)
      (filter === "all" || c.unread > 0 || c.app.id === active?.id) &&
      (!q || `${c.app.companies?.name ?? ""} ${c.app.jobs?.title ?? ""}`.toLowerCase().includes(q)),
  );

  function openConversation(app) {
    setActive(app);
    setOpen(true);
    // Les messages reçus sont marqués lus à l'ouverture : on l'anticipe dans la liste
    setMessages((prev) => prev.map((m) => (m.apply_id === app.id && m.sender_id !== me ? { ...m, is_read: true } : m)));
  }

  if (!applications) return <PageSkeleton />;

  // Comme dans l'app : plus d'envoi après un refus ni si le recruteur n'a plus la messagerie
  const lockedNote = !active
    ? null
    : active.current_status === "rejected"
      ? "Candidature refusée : la conversation est fermée."
      : !canMessageCandidates(active.companies?.subscription_status)
        ? "Le recruteur n'a plus accès à la messagerie : vous ne pouvez plus lui écrire ici."
        : null;

  const conversation = active && (
    <MessagingSheet
      key={active.id}
      inline={wide}
      open={wide || open}
      onClose={() => (wide ? setActive(null) : setOpen(false))}
      application={active}
      meId={me}
      lockedNote={lockedNote}
      recipient={{ id: active.companies?.id, name: active.companies?.name, avatarUrl: active.companies?.logo_url }}
      emptyHint="Écrivez au recruteur : il recevra une notification."
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Messages"
        description={
          unreadTotal
            ? `${unreadTotal} conversation${unreadTotal > 1 ? "s" : ""} avec des messages non lus.`
            : "Vos échanges avec les recruteurs."
        }
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/dashboard/candidat/candidatures">Mes candidatures</Link>
          </Button>
        }
      />

      {conversations.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <MessageCircle className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-1 font-semibold text-[1.0625rem]">Aucune conversation</p>
          <p className="max-w-sm text-muted-foreground text-sm leading-relaxed">
            Quand un recruteur sélectionne votre candidature, il peut vous écrire. Vos échanges apparaîtront ici et dans
            l'app.
          </p>
          <Button asChild className="mt-3 rounded-full">
            <Link href="/dashboard/candidat/offres">Trouver une offre</Link>
          </Button>
        </div>
      ) : (
        <div className="lg:grid lg:h-[calc(100dvh-13rem)] lg:min-h-[30rem] lg:grid-cols-[22rem_minmax(0,1fr)] lg:overflow-hidden lg:rounded-2xl lg:border lg:border-border/60 lg:bg-card lg:shadow-xs xl:grid-cols-[24rem_minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col gap-3 lg:border-border/60 lg:border-r lg:p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-stretch">
              <Segmented
                label="Filtrer les conversations"
                value={filter}
                onChange={setFilter}
                options={[
                  { key: "all", label: "Toutes", count: conversations.length },
                  { key: "unread", label: "Non lues", count: unreadTotal },
                ]}
              />
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Entreprise ou offre"
                className="sm:w-72 lg:w-full"
              />
            </div>

            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
                <p className="font-medium">{filter === "unread" ? "Vous êtes à jour" : "Aucun résultat"}</p>
                <p className="text-muted-foreground text-sm">
                  {filter === "unread" ? "Tous les messages des recruteurs sont lus." : "Essayez un autre nom."}
                </p>
              </div>
            ) : (
              <ul
                aria-label="Conversations"
                className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>li+li]:border-border/60 [&>li+li]:border-t lg:-mx-1 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:rounded-none lg:border-0 lg:bg-transparent lg:px-1 lg:shadow-none lg:[&>li+li]:border-t-0"
              >
                {visible.map(({ app, last, unread }) => (
                  <ConversationRow
                    key={app.id}
                    app={app}
                    last={last}
                    unread={unread}
                    mine={last.sender_id === me}
                    selected={wide && active?.id === app.id}
                    onOpen={() => openConversation(app)}
                  />
                ))}
              </ul>
            )}
          </div>

          {wide && (
            <div className="hidden min-h-0 min-w-0 lg:block">
              {conversation || (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
                  <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <MessageCircle className="size-6" aria-hidden="true" />
                  </span>
                  <p className="mt-1 font-medium">Choisissez une conversation</p>
                  <p className="max-w-xs text-muted-foreground text-sm">
                    Vos échanges avec chaque recruteur s'affichent ici.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!wide && conversation}
    </div>
  );
}

/** Une conversation dans la liste : logo, entreprise, offre, dernier message, non lus. */
function ConversationRow({ app, last, unread, mine, selected, onOpen }) {
  const name = app.companies?.name || "Entreprise";
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-3.5 px-4 py-3.5 text-left outline-none transition-colors duration-200 [-webkit-tap-highlight-color:transparent] hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0 lg:rounded-xl lg:px-3 lg:py-3",
          selected && "bg-primary/8 hover:bg-primary/10 lg:bg-primary/10",
        )}
      >
        <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary text-sm">
          {app.companies?.logo_url ? (
            // biome-ignore lint/performance/noImgElement: logo hébergé sur Supabase Storage
            <img src={app.companies.logo_url} alt="" className="size-full bg-white object-contain" />
          ) : (
            initials(name)
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className={cn("truncate text-[0.9375rem]", unread ? "font-semibold text-foreground" : "font-medium")}>
              {name}
            </span>
            <time
              dateTime={last.created_at}
              className={cn(
                "shrink-0 text-xs tabular-nums",
                unread ? "font-semibold text-primary" : "text-muted-foreground",
              )}
            >
              {when(last.created_at)}
            </time>
          </span>
          <span className="block truncate text-muted-foreground text-xs">{app.jobs?.title}</span>
          <span className="mt-0.5 flex items-center justify-between gap-3">
            <span className={cn("truncate text-sm", unread ? "text-foreground" : "text-muted-foreground")}>
              {mine && <span className="text-muted-foreground">Vous : </span>}
              {last.content}
            </span>
            {unread > 0 && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 font-semibold text-[0.6875rem] text-primary-foreground tabular-nums">
                {unread > 99 ? "99+" : unread}
                <span className="sr-only">{` message${unread > 1 ? "s" : ""} non lu${unread > 1 ? "s" : ""}`}</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
