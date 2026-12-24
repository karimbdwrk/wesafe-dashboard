"use client";

import { useCallback, useEffect, useState } from "react";

import { usePathname } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Pastilles du menu candidat : messages des recruteurs non lus et contrats à
 * signer. La RLS limite les lectures aux conversations et candidatures du
 * candidat ; recalcul en direct (Realtime) et à chaque changement de page.
 * @returns {Record<string, number>} nombre par URL de menu
 */
export function useCandidateNavCounts(enabled: boolean): Record<string, number> {
  const path = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});

  const refresh = useCallback(async (id: string) => {
    const [messages, toSign] = await Promise.all([
      supabase.from("messages").select("id", { count: "exact", head: true }).neq("sender_id", id).eq("is_read", false),
      supabase
        .from("applications")
        .select("id", { count: "exact", head: true })
        .eq("candidate_id", id)
        .eq("current_status", "contract_sent"),
    ]);
    setCounts({
      "/dashboard/candidat/messages": messages.count ?? 0,
      "/dashboard/candidat/candidatures": toSign.count ?? 0,
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [enabled]);

  // Changement de page : une conversation ouverte ou un contrat signé change les compteurs
  // biome-ignore lint/correctness/useExhaustiveDependencies: path sert uniquement de déclencheur
  useEffect(() => {
    if (enabled && userId) refresh(userId);
  }, [enabled, userId, path, refresh]);

  useEffect(() => {
    if (!enabled || !userId) return;
    const channel = supabase
      .channel(`candidate-nav-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => refresh(userId))
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "applications", filter: `candidate_id=eq.${userId}` },
        () => refresh(userId),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [enabled, userId, refresh]);

  return enabled ? counts : {};
}
