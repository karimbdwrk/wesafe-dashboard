"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie } from "@/lib/supabase/user-role";

/**
 * Tout le dashboard exige une session. La session Supabase vit dans le
 * localStorage (pas de cookie), le middleware ne peut donc pas la vérifier :
 * ce garde le fait côté navigateur, avant d'afficher quoi que ce soit.
 * Sans session (jamais connecté, déconnecté, session expirée) → page d'accueil.
 * La vraie protection des données reste la RLS.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const leave = () => {
      // Cookie de rôle périmé : sans lui, le middleware n'aiguille plus un visiteur déconnecté
      clearUserRoleCookie();
      router.replace("/");
    };

    // getSession lit le stockage local et rafraîchit le jeton si besoin (null si impossible)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session) setReady(true);
      else leave();
    });

    // Déconnexion pendant la visite (autre onglet, jeton révoqué…)
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) leave();
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  if (!ready) return null;
  return <>{children}</>;
}
