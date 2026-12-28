"use client";

// Paiement ouvert depuis l'app mobile, dans une feuille de l'app (utils/openCheckout.js de l'app) :
// l'achat a été choisi dans l'app, la page lance directement le paiement, sans menu ni choix.
//   ?achat=abonnement&plan=<clé>&cycle=monthly|yearly        formule entreprise
//   ?achat=abonnement-centre&plan=<clé>&cycle=monthly|yearly formule centre
//   ?achat=credits&type=pack|unite[&quantite=n]                crédits Last Minute
//   ?achat=sponsoring&offre=<id>&duree=1w|2w|1m                sponsoring d'une annonce
// Abonnement déjà en cours : fenêtre de changement d'offre (montant au prorata, carte enregistrée).
// Fin (payé, programmé, annulé) : lien wesafe-app://paiement?statut=… qui ferme la feuille.
// Connexion : jeton de l'app dans le hash, échangé par /auth/app avant d'arriver ici.
import { Suspense, useEffect, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";

import { CheckoutElementsProvider } from "@stripe/react-stripe-js/checkout";
import { loadStripe } from "@stripe/stripe-js";
import { Loader2, Lock, X } from "lucide-react";

import { PlanChangeDialog } from "@/app/(main)/dashboard/_components/plan-change";
import { PaymentForm, PaymentFormSkeleton } from "@/app/(main)/dashboard/paiement/_components/payment-form";
import { STRIPE_FONTS, stripeAppearance } from "@/app/(main)/dashboard/paiement/_components/stripe-appearance";
import { Button } from "@/components/ui/button";
import { paymentReturnLink } from "@/lib/app-return";
import { CENTER_PLANS, COMPANY_PLANS } from "@/lib/billing/plans";
import { PUBLISHABLE_KEY } from "@/lib/billing/start-checkout";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";

let stripePromise;
const getStripe = () => {
  stripePromise ??= loadStripe(PUBLISHABLE_KEY, { locale: "fr" });
  return stripePromise;
};

const cycleOf = (q) => (q.get("cycle") === "yearly" ? "yearly" : "monthly");

/** Achats possibles depuis l'app. */
const PURCHASES = {
  abonnement: {
    title: "Souscrire à votre formule",
    account: "company",
    route: "/api/stripe/create-checkout-session",
    body: (q, id) => ({ companyId: id, planKey: q.get("plan"), cycle: cycleOf(q) }),
    labelOf: (k) => COMPANY_PLANS[k]?.label ?? k,
  },
  "abonnement-centre": {
    title: "Abonnement de votre centre",
    account: "center",
    route: "/api/stripe/center-checkout",
    body: (q, id) => ({ centerId: id, planKey: q.get("plan"), cycle: cycleOf(q) }),
    labelOf: (k) => CENTER_PLANS[k]?.label ?? k,
  },
  credits: {
    title: "Acheter des crédits Last Minute",
    route: "/api/stripe/buy-credits",
    body: (q, id) =>
      q.get("type") === "unite"
        ? { companyId: id, kind: "unit", quantity: Number(q.get("quantite")) || 1 }
        : { companyId: id, kind: "pack", quantity: 1 },
  },
  sponsoring: {
    title: "Sponsoriser votre annonce",
    route: "/api/stripe/create-sponsorship-session",
    body: (q, id) => ({ companyId: id, jobId: q.get("offre"), duration: q.get("duree") }),
  },
};

async function postJson(route, body) {
  const res = await postWithAuth(route, body);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function AppPayment() {
  const query = useSearchParams();
  const achat = query.get("achat");
  const purchase = PURCHASES[achat];
  const [state, setState] = useState({ phase: "loading" });
  const [appearance, setAppearance] = useState(null);
  const started = useRef(false);
  const leaving = useRef(false);

  // Rend la main à l'app (une seule fois : la fenêtre de changement d'offre se ferme après onDone)
  function backToApp(status) {
    if (leaving.current) return;
    leaving.current = true;
    window.location.replace(paymentReturnLink(status, achat));
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    setAppearance(stripeAppearance({ fontSizeBase: "16px" }));

    async function run() {
      if (!purchase) throw new Error("Achat inconnu. Revenez dans l'app et réessayez.");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Votre session a expiré. Revenez dans l'app et réessayez.");

      // Formule déjà payante : changement d'offre au lieu d'un nouvel abonnement
      if (purchase.account) {
        const status = await postJson("/api/stripe/change-plan", {
          account: purchase.account,
          accountId: user.id,
          action: "status",
        }).catch(() => null);
        if (status?.ok && status.data.subscription) {
          const { planKey, cycle } = purchase.body(query, user.id);
          setState({ phase: "change", accountId: user.id, target: { plan: planKey, cycle } });
          return;
        }
      }

      const { data } = await postJson(purchase.route, {
        ...purchase.body(query, user.id),
        elements: true,
        app: true,
      });
      if (data.clientSecret && PUBLISHABLE_KEY) {
        setState({ phase: "checkout", clientSecret: data.clientSecret, defaults: data.defaults ?? null });
      } else {
        throw new Error(data.error ?? "Le paiement n'a pas pu être préparé. Réessayez dans un instant.");
      }
    }

    run().catch((err) => setState({ phase: "error", message: err.message }));
  }, [purchase, query]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 pt-5 pb-8 sm:px-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-semibold text-2xl leading-tight tracking-[-0.02em]">{purchase?.title ?? "Paiement"}</h1>
          <p className="mt-1 text-muted-foreground text-sm">Facture émise automatiquement.</p>
        </div>
        <button
          type="button"
          onClick={() => backToApp("annule")}
          aria-label="Fermer"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground transition-opacity active:opacity-60"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>

      {state.phase === "loading" || (state.phase === "checkout" && !appearance) ? (
        <PaymentFormSkeleton />
      ) : state.phase === "error" ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border px-4 py-4">
          <p className="text-sm">{state.message}</p>
          <Button variant="outline" onClick={() => backToApp("annule")}>
            Retourner dans l&apos;app
          </Button>
        </div>
      ) : state.phase === "change" ? (
        <>
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Changement de formule…
          </div>
          <PlanChangeDialog
            account={purchase.account}
            accountId={state.accountId}
            target={state.target}
            labelOf={purchase.labelOf}
            onOpenChange={(open) => !open && backToApp("annule")}
            onDone={({ mode }) => backToApp(mode === "later" ? "programme" : "ok")}
          />
        </>
      ) : (
        <CheckoutElementsProvider
          stripe={getStripe()}
          options={{
            clientSecret: state.clientSecret,
            elementsOptions: { appearance, fonts: STRIPE_FONTS, loader: "auto" },
          }}
        >
          <PaymentForm
            defaults={state.defaults}
            cancelPath={`/paiement-app/retour?achat=${encodeURIComponent(achat ?? "")}`}
            onCancel={() => backToApp("annule")}
          />
        </CheckoutElementsProvider>
      )}

      <p className="mt-auto flex items-center justify-center gap-1.5 text-muted-foreground text-xs">
        <Lock className="size-3" aria-hidden />
        Paiement sécurisé par Stripe sur wesafeapp.fr
      </p>
    </div>
  );
}

export default function AppPaymentPage() {
  return (
    <Suspense fallback={null}>
      <AppPayment />
    </Suspense>
  );
}
