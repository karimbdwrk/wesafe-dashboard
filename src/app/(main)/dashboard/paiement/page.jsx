"use client";

// Page de paiement du site : récapitulatif et formulaire à nous, champ de paiement Stripe.
// La session est créée par une route /api/stripe/* (useStartCheckout) et gardée pour l'onglet.
import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { CheckoutElementsProvider } from "@stripe/react-stripe-js/checkout";
import { loadStripe } from "@stripe/stripe-js";
import { ArrowLeft } from "lucide-react";

import { EmptyState } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { clearPendingCheckout, PUBLISHABLE_KEY, readPendingCheckout } from "@/lib/billing/start-checkout";

import { PaymentForm, PaymentFormSkeleton } from "./_components/payment-form";
import { STRIPE_FONTS, stripeAppearance } from "./_components/stripe-appearance";

let stripePromise;
const getStripe = () => {
  if (!stripePromise) stripePromise = loadStripe(PUBLISHABLE_KEY, { locale: "fr" });
  return stripePromise;
};

export default function PaymentPage() {
  const router = useRouter();
  const [pending, setPending] = useState(undefined);
  const [appearance, setAppearance] = useState(null);

  useEffect(() => {
    setPending(readPendingCheckout());
    setAppearance(stripeAppearance());
  }, []);

  // « Retour » = paiement abandonné : la page d'origine affiche son message habituel
  function cancel() {
    const back = pending?.cancelPath ?? "/dashboard";
    clearPendingCheckout();
    router.replace(back);
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <button
          type="button"
          onClick={cancel}
          className="-ml-1 inline-flex w-fit items-center gap-1 rounded-md px-1 text-muted-foreground text-sm transition-colors hover:text-foreground active:opacity-60"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Retour
        </button>
        <div>
          <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">
            {pending?.title ?? "Paiement"}
          </h1>
          <p className="mt-1.5 text-muted-foreground text-sm">Paiement sécurisé, facture émise automatiquement.</p>
        </div>
      </header>

      {pending === undefined || (pending && !appearance) ? (
        <PaymentFormSkeleton />
      ) : !pending || !PUBLISHABLE_KEY ? (
        <EmptyState
          title="Aucun paiement en cours"
          description="Choisissez une formule ou des crédits depuis votre espace pour payer."
          action={<Button onClick={() => router.replace("/dashboard")}>Revenir à mon espace</Button>}
        />
      ) : (
        <CheckoutElementsProvider
          stripe={getStripe()}
          options={{
            clientSecret: pending.clientSecret,
            elementsOptions: { appearance, fonts: STRIPE_FONTS, loader: "auto" },
          }}
        >
          <PaymentForm defaults={pending.defaults} cancelPath={pending.cancelPath} onCancel={cancel} />
        </CheckoutElementsProvider>
      )}
    </div>
  );
}
