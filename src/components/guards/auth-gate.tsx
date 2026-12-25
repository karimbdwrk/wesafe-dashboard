"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie, dropOrphanSession } from "@/lib/supabase/user-role";

/**
 * Tout le dashboard exige une session. La session Supabase vit dans le
 * localStorage (pas de cookie), le middleware ne peut donc pas la vérifier :
 * ce garde le fait côté navigateur, avant d'afficher quoi que ce soit.
 * Sans session (jamais connecté, session expirée) → connexion, puis retour sur
 * la page demandée (lien d'un email, par exemple). Déconnexion → page d'accueil.
 * Session d'un compte qui n'existe plus : fermée (dropOrphanSession).
 * La vraie protection des données reste la RLS.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const leave = (toLogin = false) => {
      // Cookie de rôle périmé : sans lui, le middleware n'aiguille plus un visiteur déconnecté
      clearUserRoleCookie();
      const next = window.location.pathname + window.location.search;
      router.replace(toLogin ? `/auth/login?next=${encodeURIComponent(next)}` : "/");
    };

    // getSession lit le stockage local et rafraîchit le jeton si besoin (null si impossible)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (!session) return leave(true);
      setReady(true);
      // Compte supprimé ou sans rôle : session fermée → SIGNED_OUT → page d'accueil
      dropOrphanSession(session.user.id);
    });

    // Déconnexion pendant la visite (autre onglet, jeton révoqué…)
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") leave();
      else if (event === "INITIAL_SESSION" && !session) leave(true);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  if (!ready) return null;
  return <>{children}</>;
}
