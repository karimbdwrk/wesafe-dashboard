"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useParams, useRouter } from "next/navigation";

import { Loader2, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { goLinkPath, notificationPath } from "@/lib/go-links";
import { supabase } from "@/lib/supabase/supabaseClient";
import { detectUserRole, homeForRole, setUserRoleCookie } from "@/lib/supabase/user-role";

/** Identifiant Android de l'app (wesafe-app/app.json > android.package). */
const ANDROID_PACKAGE = "com.aizensecu.wesafe";
/** Choix « Continuer sur le site » mémorisé sur iPhone (l'app n'est pas installée). */
const PREFER_WEB_KEY = "wesafe:go-prefer-web";

/** Plateforme mobile d'après le navigateur (null sur ordinateur). */
function mobilePlatform() {
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return null;
}

/**
 * Lien d'un email (/go/<cible>[/<id>]).
 *
 * Sur un téléphone où l'app est installée, le système l'ouvre directement
 * (liens universels / App Links : /.well-known/* et app.json). Si le lien
 * arrive quand même ici (fichiers .well-known absents, lien passé par une
 * redirection de suivi des clics…) :
 * - Android : intent:// ouvre l'app, sinon Chrome revient ici avec ?web=1 ;
 * - iPhone : choix « Ouvrir dans l'app » / « Continuer sur le site » (un
 *   schéma inconnu afficherait une erreur de Safari si l'app est absente),
 *   le choix du site est mémorisé.
 * Sur ordinateur, ou sur le site choisi : connexion si besoin, puis page du
 * rôle (src/lib/go-links.js).
 */
export default function GoLinkPage() {
  const router = useRouter();
  const { path } = useParams();
  const started = useRef(false);
  // null : décision en cours ; "ios" : choix proposé ; "web" : suite sur le site
  const [mode, setMode] = useState(null);
  const segments = useMemo(() => (Array.isArray(path) ? path : [path]).filter(Boolean).map(decodeURIComponent), [path]);
  const appPath = `go/${segments.map(encodeURIComponent).join("/")}`;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const platform = params.get("web") === "1" ? null : mobilePlatform();
    if (platform === "android") {
      const fallback = new URL(window.location.href);
      fallback.searchParams.set("web", "1");
      window.location.replace(
        `intent://${appPath}#Intent;scheme=wesafe-app;package=${ANDROID_PACKAGE};` +
          `S.browser_fallback_url=${encodeURIComponent(fallback.toString())};end`,
      );
      return;
    }
    if (platform === "ios" && localStorage.getItem(PREFER_WEB_KEY) !== "1") {
      setMode("ios");
      return;
    }
    setMode("web");
  }, [appPath]);

  useEffect(() => {
    if (mode !== "web" || started.current) return;
    started.current = true;

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        // ?web=1 gardé : après la connexion, pas de nouvelle tentative d'ouvrir l'app
        router.replace(`/auth/login?next=${encodeURIComponent(`${window.location.pathname}?web=1`)}`);
        return;
      }

      const role = await detectUserRole(session.user.id);
      if (!role || role === "deleted") {
        router.replace("/dashboard/default");
        return;
      }
      // Le middleware aiguille les pages du tableau de bord avec ce cookie
      setUserRoleCookie(role);

      if (segments[0] === "notification" && segments[1]) {
        const { data } = await supabase
          .from("notifications")
          .select("type, entity_type, entity_id, metadata")
          .eq("id", segments[1])
          .maybeSingle();
        router.replace(data ? notificationPath(data, role) : homeForRole(role));
        return;
      }
      router.replace(goLinkPath(segments, role));
    })();
  }, [mode, router, segments]);

  if (mode === "ios") {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Smartphone className="size-6" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-semibold text-xl tracking-[-0.015em]">Ouvrir dans l'app WeSafe ?</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Si l'app est installée sur votre téléphone, la page s'y ouvre directement.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2">
            <Button asChild size="lg" className="w-full rounded-full">
              <a href={`wesafe-app://${appPath}`}>Ouvrir dans l'app</a>
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="w-full rounded-full"
              onClick={() => {
                localStorage.setItem(PREFER_WEB_KEY, "1");
                setMode("web");
              }}
            >
              Continuer sur le site
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <output className="flex min-h-dvh items-center justify-center" aria-label="Ouverture de la page">
      <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
    </output>
  );
}
