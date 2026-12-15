"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { WesafeLogo } from "@/components/wesafe-logo";
import { appDeepLink, rememberAppReturn } from "@/lib/app-return";
import { safeNext } from "@/lib/safe-next";
import { supabase } from "@/lib/supabase/supabaseClient";
import { detectUserRole, homeForRole, setUserRoleCookie } from "@/lib/supabase/user-role";

/** `sub` du JWT de l'app (sans vérification : sert seulement à comparer). */
function jwtSubject(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).sub ?? null;
  } catch {
    return null;
  }
}

/**
 * Arrivée depuis l'app mobile (voir scripts/app-handoff-boot.tsx).
 * Échange le jeton de l'app contre une session propre au site, puis ouvre la
 * page demandée (?next=).
 */
export default function AppHandoffPage() {
  const router = useRouter();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const [loginHref, setLoginHref] = useState("/auth/login");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get("access_token");
    const next = safeNext(new URLSearchParams(window.location.search).get("next"));
    // Le jeton ne doit rester ni dans l'URL ni dans l'historique
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    // Bouton « Retourner dans l'app » (les anciennes versions n'envoient pas return)
    rememberAppReturn(params.get("return"));
    setLoginHref(next ? `/auth/login?next=${encodeURIComponent(next)}` : "/auth/login");

    async function run() {
      if (!accessToken) throw new Error("Lien incomplet");

      const res = await fetch("/api/auth/app-handoff", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (res.ok) {
        const { token_hash } = await res.json();
        const { error } = await supabase.auth.verifyOtp({ token_hash, type: "magiclink" });
        if (error) throw error;
      } else {
        // Deuxième ouverture rapprochée : le site a peut-être déjà la bonne session
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || user.id !== jwtSubject(accessToken)) throw new Error("Session de l'app refusée");
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      const role = user ? await detectUserRole(user.id) : null;
      if (!role || role === "deleted") {
        await supabase.auth.signOut({ scope: "local" });
        throw new Error("Compte sans accès au site");
      }

      setUserRoleCookie(role);
      router.replace(next ?? homeForRole(role));
    }

    run().catch((err) => {
      console.error("[auth/app]", err);
      setFailed(true);
    });
  }, [router]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <WesafeLogo width={120} height={40} className="h-9 w-auto" priority />
      {failed ? (
        <div className="flex max-w-sm flex-col items-center gap-4">
          <div className="space-y-1">
            <h1 className="font-semibold text-xl">Connexion à reprendre</h1>
            <p className="text-muted-foreground text-sm">
              Nous n&apos;avons pas pu reprendre votre session de l&apos;app. Connectez-vous avec les mêmes identifiants
              pour continuer.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild>
              <Link href={loginHref}>Se connecter</Link>
            </Button>
            <Button asChild variant="outline">
              <a href={appDeepLink("")}>Retourner dans l&apos;app</a>
            </Button>
          </div>
        </div>
      ) : (
        <output className="flex items-center gap-2 text-muted-foreground text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Connexion à votre compte WeSafe…
        </output>
      )}
    </div>
  );
}
