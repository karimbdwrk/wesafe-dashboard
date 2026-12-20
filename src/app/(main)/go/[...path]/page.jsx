"use client";

import { useEffect, useRef } from "react";

import { useParams, useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";

import { goLinkPath, notificationPath } from "@/lib/go-links";
import { supabase } from "@/lib/supabase/supabaseClient";
import { detectUserRole, homeForRole, setUserRoleCookie } from "@/lib/supabase/user-role";

/**
 * Lien d'un email (/go/<cible>[/<id>]) ouvert dans un navigateur : sans l'app,
 * ou sur ordinateur. Connexion demandée si besoin, puis redirection vers la
 * page du rôle (src/lib/go-links.js).
 */
export default function GoLinkPage() {
  const router = useRouter();
  const { path } = useParams();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const segments = (Array.isArray(path) ? path : [path]).filter(Boolean).map(decodeURIComponent);

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace(`/auth/login?next=${encodeURIComponent(window.location.pathname)}`);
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
  }, [path, router]);

  return (
    <output className="flex min-h-dvh items-center justify-center" aria-label="Ouverture de la page">
      <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
    </output>
  );
}
