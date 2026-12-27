"use client";

// Retour de Stripe après un paiement lancé depuis l'app (page /paiement-app) : rend la main à
// l'app, qui ferme sa feuille de paiement et se met à jour. Bouton de secours si rien ne se passe.
import { Suspense, useEffect } from "react";

import { useSearchParams } from "next/navigation";

import { CheckCircle2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { paymentReturnLink } from "@/lib/app-return";

function AppPaymentReturn() {
  const query = useSearchParams();
  // Sans statut (paiement déjà effectué, rouvert) : considéré comme payé
  const cancelled = query.get("statut") === "annule";
  const link = paymentReturnLink(cancelled ? "annule" : "ok", query.get("achat"));

  useEffect(() => {
    window.location.replace(link);
  }, [link]);

  const Icon = cancelled ? XCircle : CheckCircle2;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <Icon className={cancelled ? "size-10 text-muted-foreground" : "size-10 text-emerald-600"} aria-hidden />
      <div className="space-y-1">
        <h1 className="font-semibold text-xl">{cancelled ? "Paiement annulé" : "Paiement confirmé"}</h1>
        <p className="text-muted-foreground text-sm">
          {cancelled ? "Aucun montant n'a été prélevé." : "Votre compte se met à jour dans l'app."}
        </p>
      </div>
      <Button asChild>
        <a href={link}>Retourner dans l&apos;app</a>
      </Button>
    </div>
  );
}

export default function AppPaymentReturnPage() {
  return (
    <Suspense fallback={null}>
      <AppPaymentReturn />
    </Suspense>
  );
}
