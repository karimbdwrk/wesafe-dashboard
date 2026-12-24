"use client";

import { useCallback, useEffect, useState } from "react";

import { usePathname } from "next/navigation";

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
  return {};
}

/**
 * Pastilles du menu (candidat : messages non lus et contrats à signer ;
 * entreprise : messages non lus et candidatures nouvelles ou mises à jour ;
 * centre : réservations en attente + messages non lus, candidatures de formateurs à examiner).
 * Recalcul en direct (Realtime) et à chaque changement de page.
 * @returns nombre par URL de menu
 */
export function useNavCounts(role: Role): Record<string, number> {
  const enabled = role === "candidate" || role === "company" || role === "center";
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
    if (role === "center") {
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
