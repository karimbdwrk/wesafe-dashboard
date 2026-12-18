"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { Lock, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { MessagingSheet } from "@/app/(main)/dashboard/_components/chat/application-chat";
import {
  EmptyState,
  ListGroup,
  PageHeader,
  PageSkeleton,
  SearchField,
  Segmented,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { canMessageCandidates } from "@/lib/company-plans";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/*
 * Messagerie de l'entreprise : toutes ses conversations avec les candidats
 * (une par candidature, table messages). La conversation s'ouvre dans le même
 * panneau que depuis Candidatures (MessagingSheet). Incluse dès Standard+ (lib/company-plans).
 */

const nameOf = (p) => [p?.firstname, p?.lastname].filter(Boolean).join(" ") || "Candidat";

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

export default function CompanyMessagesPage() {
  const [companyId, setCompanyId] = useState(null);
  const [plan, setPlan] = useState(null);
  const [applications, setApplications] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setCompanyId(user.id);
    const { data: company } = await supabase
      .from("companies")
      .select("subscription_status")
      .eq("id", user.id)
      .maybeSingle();
    setPlan(company?.subscription_status ?? "standard");
    const { data: apps, error } = await supabase
      .from("applications")
      .select("id, candidate_id, current_status, profiles(id, firstname, lastname, avatar_url), jobs(id, title)")
      .eq("company_id", user.id);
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

  // Nouveaux messages et accusés de lecture en direct (la RLS limite aux conversations de l'entreprise)
  useEffect(() => {
    if (!companyId) return;
    const channel = supabase
      .channel(`company-inbox-${companyId}`)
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
  }, [companyId]);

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
      if (m.sender_id !== companyId && !m.is_read) c.unread += 1;
      map.set(m.apply_id, c);
    }
    return [...map.values()].sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));
  }, [applications, messages, companyId]);

  const unreadTotal = conversations.filter((c) => c.unread > 0).length;
  const q = query.trim().toLowerCase();
  const visible = conversations.filter(
    (c) =>
      (filter === "all" || c.unread > 0) &&
      (!q || `${nameOf(c.app.profiles)} ${c.app.jobs?.title ?? ""}`.toLowerCase().includes(q)),
  );

  function openConversation(app) {
    setActive(app);
    setOpen(true);
    // Les messages reçus sont marqués lus à l'ouverture : on l'anticipe dans la liste
    setMessages((prev) =>
      prev.map((m) => (m.apply_id === app.id && m.sender_id !== companyId ? { ...m, is_read: true } : m)),
    );
  }

  if (!applications) return <PageSkeleton />;

  if (!canMessageCandidates(plan)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Messagerie" />
        <EmptyState
          icon={Lock}
          title="Réservée aux abonnements Standard+ et Premium"
          description="Échangez avec les candidats que vous avez sélectionnés, dans l'app ou sur le site, et retrouvez toutes vos conversations ici."
          action={
            <Button asChild className="rounded-full">
              <Link href="/dashboard/billing">Voir les abonnements</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Messagerie"
        description="Vos échanges avec les candidats, du plus récent au plus ancien."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/dashboard/my-applications">Voir les candidatures</Link>
          </Button>
        }
      />

      {conversations.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="Aucune conversation"
          description="Sélectionnez un candidat dans Candidatures, puis écrivez-lui avec le bouton « Messagerie ». Vos échanges apparaîtront ici."
          action={
            <Button asChild className="rounded-full">
              <Link href="/dashboard/my-applications">Voir les candidatures</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
              placeholder="Rechercher un candidat ou une offre"
              className="sm:w-72"
            />
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title={filter === "unread" ? "Vous êtes à jour" : "Aucun résultat"}
              description={filter === "unread" ? "Tous les messages des candidats sont lus." : undefined}
            />
          ) : (
            <ListGroup>
              {visible.map(({ app, last, unread }) => {
                const name = nameOf(app.profiles);
                const mine = last.sender_id === companyId;
                return (
                  <li key={app.id}>
                    <button
                      type="button"
                      onClick={() => openConversation(app)}
                      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left outline-none transition-colors [-webkit-tap-highlight-color:transparent] hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted"
                    >
                      <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary text-sm">
                        {app.profiles?.avatar_url ? (
                          // biome-ignore lint/performance/noImgElement: avatar hébergé sur Supabase Storage
                          <img src={app.profiles.avatar_url} alt="" className="size-full object-cover" />
                        ) : (
                          name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((w) => w[0]?.toUpperCase())
                            .join("")
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span
                            className={cn(
                              "truncate text-[0.9375rem]",
                              unread ? "font-semibold text-foreground" : "font-medium",
                            )}
                          >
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
                          <span
                            className={cn("truncate text-sm", unread ? "text-foreground" : "text-muted-foreground")}
                          >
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
              })}
            </ListGroup>
          )}
        </>
      )}

      <MessagingSheet open={open} onClose={() => setOpen(false)} application={active} companyId={companyId} />
    </div>
  );
}
