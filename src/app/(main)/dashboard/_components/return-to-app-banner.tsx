"use client";

import { useEffect, useState } from "react";

import { usePathname, useSearchParams } from "next/navigation";

import { Smartphone, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { appDeepLink, clearAppReturn, getAppReturn } from "@/lib/app-return";

/** Paramètres posés par Stripe au retour d'un paiement réussi. */
const SUCCESS_PARAMS = ["success", "credits_success", "lastminute_success", "sponsorship_success"];

/**
 * Bandeau affiché quand l'utilisateur arrive de l'app mobile : un bouton le
 * renvoie sur l'écran de l'app d'où il vient (l'app se met à jour seule).
 */
export function ReturnToAppBanner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [route, setRoute] = useState<string | null>(null);
  // Mémorisé : les pages retirent ces paramètres de l'URL juste après le toast
  const [paid, setPaid] = useState(false);

  // Relu à chaque navigation : le flag est posé par /auth/app
  // biome-ignore lint/correctness/useExhaustiveDependencies: relecture voulue à chaque page
  useEffect(() => {
    setRoute(getAppReturn());
  }, [pathname]);

  useEffect(() => {
    if (SUCCESS_PARAMS.some((key) => searchParams.get(key) === "true")) setPaid(true);
  }, [searchParams]);

  if (route === null) return null;

  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border bg-muted/50 px-4 py-3">
      <Smartphone className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="flex-1 text-sm">
        {paid
          ? "Paiement confirmé. Votre compte dans l'app est déjà à jour."
          : "Vous venez de l'app WeSafe. Vous pourrez y revenir une fois terminé."}
      </p>
      <Button asChild size="sm">
        <a href={appDeepLink(route)}>Retourner dans l&apos;app</a>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Masquer"
        onClick={() => {
          clearAppReturn();
          setRoute(null);
        }}
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}
