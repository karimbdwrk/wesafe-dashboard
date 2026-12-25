"use client";

import { useCallback, useEffect, useState } from "react";

import { usePathname } from "next/navigation";

import { countPendingProfiles, PENDING_COMPANY_FIELDS, pendingOrFilter } from "@/lib/admin/pending";
import { supabase } from "@/lib/supabase/supabaseClient";

type Role = "company" | "candidate" | "center" | "admin" | "super_admin" | null | undefined;

const head = { count: "exact", head: true } as const;

/** Compteurs par URL de menu, selon le rôle. La RLS limite les lectures aux données du compte. */
async function countsFor(role: Role, id: string): Promise<Record<string, number>> {
  if (role === "candidate") {
    const [messages, toSign] = await Promise.all([
      supabase.from("messages").select("id", head).neq("sender_id", id).eq("is_read", false),
      supabase.from("applications").select("id", head).eq("candidate_id", id).eq("current_status", "contract_sent"),
    ]);
    return {
      "/dashboard/candidat/messages": messages.count ?? 0,
      "/dashboard/candidat/candidatures": toSign.count ?? 0,
    };
  }
  if (role === "company") {
    // company_notification : nouvelle candidature ou mise à jour (signature du candidat…),
    // remis à false à l'ouverture de la candidature, comme dans l'app
    const [messages, updates] = await Promise.all([
      supabase.from("messages").select("id", head).neq("sender_id", id).eq("is_read", false),
      supabase.from("applications").select("id", head).eq("company_id", id).eq("company_notification", true),
    ]);
    return {
      "/dashboard/messagerie": messages.count ?? 0,
      "/dashboard/my-applications": updates.count ?? 0,
    };
  }
  if (role === "center") {
    // La RLS limite aux réservations des sessions du centre et à leurs messages ;
    // candidatures : filtre explicite sur les offres du centre
    const [bookings, messages, applications] = await Promise.all([
      supabase.from("training_bookings").select("id", head).eq("status", "pending"),
      supabase.from("training_booking_messages").select("id", head).neq("sender_id", id).eq("is_read", false),
      supabase
        .from("trainer_job_applications")
        .select("id, trainer_job_offers!inner(center_id)", head)
        .eq("status", "applied")
        .eq("trainer_job_offers.center_id", id),
    ]);
    return {
      "/dashboard/centre/reservations": (bookings.count ?? 0) + (messages.count ?? 0),
      "/dashboard/centre/recrutement": applications.count ?? 0,
    };
  }
  if (role === "admin" || role === "super_admin") {
    // Mêmes règles que l'accueil admin ; une rubrique non autorisée (RLS) compte 0 et n'est pas au menu
    const settle = <T>(p: PromiseLike<T>, fallback: T) => Promise.resolve(p).catch(() => fallback);
    const [support, companies, profiles, queue] = await Promise.all([
      supabase.from("support_messages").select("id", head).eq("is_read", false).neq("sender_id", id),
      supabase.from("companies").select("id", head).or(pendingOrFilter(PENDING_COMPANY_FIELDS)),
      settle(countPendingProfiles(), 0),
      supabase.rpc("admin_training_review_queue"),
    ]);
    const items: { kind?: string; owner_id?: string }[] = Array.isArray(queue.data) ? queue.data : [];
    // Comptes à traiter (même règle que le filtre « En attente » des pages) : un par centre / formateur
    const owners = (kinds: string[]) =>
      new Set(items.filter((i) => kinds.includes(i.kind ?? "")).map((i) => i.owner_id)).size;
    return {
      "/dashboard/messages": support.count ?? 0,
      "/dashboard/candidats": profiles ?? 0,
      "/dashboard/entreprises": companies.count ?? 0,
      "/dashboard/formation/centres": owners(["center", "center_document"]),
      "/dashboard/formation/formateurs": owners(["trainer_document", "trainer_category"]),
    };
  }
  return {};
}

/**
 * Pastilles du menu (candidat : messages non lus et contrats à signer ;
 * entreprise : messages non lus et candidatures nouvelles ou mises à jour ;
 * centre : réservations en attente + messages non lus, candidatures de formateurs à examiner ;
 * admin : messages support non lus, comptes à vérifier, file de validation formation).
 * Recalcul en direct (Realtime) et à chaque changement de page.
 * @returns nombre par URL de menu
 */
export function useNavCounts(role: Role): Record<string, number> {
  const enabled = Boolean(role);
  const path = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});

  const refresh = useCallback(async (id: string) => setCounts(await countsFor(role, id)), [role]);

  useEffect(() => {
    if (!enabled) return;
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [enabled]);

  // Changement de page : une conversation ouverte ou une candidature consultée change les compteurs
  // biome-ignore lint/correctness/useExhaustiveDependencies: path sert uniquement de déclencheur
  useEffect(() => {
    if (enabled && userId) refresh(userId);
  }, [enabled, userId, path, refresh]);

  useEffect(() => {
    if (!enabled || !userId) return;
    const onChange = () => refresh(userId);
    const channel = supabase.channel(`nav-counts-${userId}`);
    if (role === "admin" || role === "super_admin") {
      // Support en direct ; comptes et file de validation recalculés à chaque changement de page
      channel.on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, onChange);
    } else if (role === "center") {
      // Événements filtrés par la RLS : seuls ceux du centre arrivent
      for (const table of ["training_bookings", "training_booking_messages", "trainer_job_applications"]) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, onChange);
      }
    } else {
      const column = role === "company" ? "company_id" : "candidate_id";
      channel
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, onChange)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "applications", filter: `${column}=eq.${userId}` },
          onChange,
        );
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [enabled, userId, role, refresh]);

  return enabled ? counts : {};
}
