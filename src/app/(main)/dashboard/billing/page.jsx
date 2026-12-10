"use client";

import { useEffect, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { Check, CreditCard, Loader2, Zap } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, PageSkeleton, Pill, SectionTitle, Segmented } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { logActivity } from "@/lib/supabase/activity";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

const PLANS = {
  standard: {
    label: "Standard",
    subtitle: "Pour démarrer",
    free: true,
    features: ["3 offres publiées par mois", "Suivi des candidatures", "Support par email"],
  },
  standard_plus: {
    label: "Standard+",
    subtitle: "Pour recruter régulièrement",
    monthly: 19,
    yearly: 199,
    features: [
      "10 offres publiées par mois",
      "Annonces prioritaires",
      "Suivi des candidatures",
      "Messagerie interne candidatures",
      "Messagerie de support prioritaire",
      "Badge entreprise vérifiée",
    ],
    highlight: true,
  },
  premium: {
    label: "Premium",
    subtitle: "Pour recruter sans limite",
    monthly: 25,
    yearly: 249,
    features: [
      "Annonces illimitées",
      "Annonces prioritaires",
      "Suivi des candidatures",
      "Messagerie interne candidatures",
      "Génération de contrats",
      "Répertoire candidats",
      "Messagerie de support prioritaire",
      "Badge entreprise vérifiée",
    ],
  },
};

function savings(plan) {
  const fullYear = plan.monthly * 12;
  return Math.round(((fullYear - plan.yearly) / fullYear) * 100);
}

export default function BillingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [yearly, setYearly] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [creditsLoading, setCreditsLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get("success") === "true") {
      toast.success("Abonnement activé ! Bienvenue sur WeSafe.");
      router.replace("/dashboard/billing");
    }
    if (searchParams.get("credits_success") === "true") {
      toast.success("10 crédits Last Minute ajoutés à votre compte !");
      router.replace("/dashboard/billing");
    }
    if (searchParams.get("cancelled") === "true") {
      toast.info("Paiement annulé.");
      router.replace("/dashboard/billing");
    }
  }, [searchParams, router]);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      const { data } = await supabase
        .from("companies")
        .select("id, name, subscription_status, stripe_customer_id, last_minute_credits")
        .eq("id", user.id)
        .maybeSingle();
      setCompany(data);
      setLoading(false);
    }
    init();
  }, []);

  async function handleCheckout(planKey) {
    if (!company?.id) return;
    setCheckoutLoading(planKey);
    logActivity(company.id, "subscription_checkout_start", { planKey, cycle: yearly ? "yearly" : "monthly" });
    const res = await postWithAuth("/api/stripe/create-checkout-session", {
      companyId: company.id,
      planKey,
      cycle: yearly ? "yearly" : "monthly",
    });
    const data = await res.json();
    if (data.url) {
      window.location.href = data.url;
    } else {
      toast.error(data.error ?? "Erreur lors de la création de la session.");
      setCheckoutLoading(null);
    }
  }

  async function handleBuyCredits() {
    if (!company?.id) return;
    setCreditsLoading(true);
    logActivity(company.id, "credits_purchase_start");
    const res = await postWithAuth("/api/stripe/buy-credits", { companyId: company.id });
    const data = await res.json();
    if (data.url) {
      window.location.href = data.url;
    } else {
      toast.error(data.error ?? "Erreur lors de la création de la session.");
      setCreditsLoading(false);
    }
  }

  async function handlePortal() {
    if (!company?.id) return;
    setPortalLoading(true);
    logActivity(company.id, "billing_portal_open");
    const res = await postWithAuth("/api/stripe/create-portal-session", { companyId: company.id });
    const data = await res.json();
    if (data.url) {
      window.location.href = data.url;
    } else {
      toast.error(data.error ?? "Erreur lors de l'ouverture du portail.");
      setPortalLoading(false);
    }
  }

  if (loading) return <PageSkeleton />;

  const currentPlan = company?.subscription_status ?? "standard";
  const hasStripeCustomer = !!company?.stripe_customer_id;
  const credits = company?.last_minute_credits ?? 0;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Facturation" description="Votre abonnement, vos paiements et vos crédits Last Minute." />

      {/* Offre actuelle + crédits */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:p-6">
          <div>
            <p className="text-muted-foreground text-sm">Offre actuelle</p>
            <p className="mt-0.5 font-semibold text-2xl tracking-[-0.02em]">
              {PLANS[currentPlan]?.label ?? currentPlan}
            </p>
            {currentPlan !== "standard" && (
              <p className="mt-1 text-muted-foreground text-sm">
                Changement d&apos;offre, résiliation et factures : depuis le portail de paiement.
              </p>
            )}
          </div>
          {hasStripeCustomer && (
            <Button
              variant="outline"
              size="sm"
              className="w-fit rounded-full"
              onClick={handlePortal}
              disabled={portalLoading}
            >
              {portalLoading ? (
                <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CreditCard className="mr-1.5 size-3.5" aria-hidden="true" />
              )}
              Gérer mon abonnement
            </Button>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted-foreground text-sm">Crédits Last Minute</p>
              <p className="mt-0.5 font-semibold text-2xl tabular-nums tracking-[-0.02em]">
                {credits}{" "}
                <span className="font-normal text-base text-muted-foreground tracking-normal">
                  crédit{credits !== 1 ? "s" : ""}
                </span>
              </p>
              <p className="mt-1 text-muted-foreground text-sm">Une offre urgente mise en avant pendant 48 h.</p>
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Zap className="size-[1.125rem]" aria-hidden="true" />
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 p-3">
            <div className="text-sm">
              <p className="font-medium">
                Pack 10 crédits · 30 € <span className="font-normal text-muted-foreground line-through">50 €</span>
              </p>
              <p className="text-muted-foreground text-xs">3 € le crédit au lieu de 5 €</p>
            </div>
            <Button size="sm" className="rounded-full" disabled={creditsLoading} onClick={handleBuyCredits}>
              {creditsLoading && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
              Acheter le pack
            </Button>
          </div>
        </div>
      </section>

      {/* Offres */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Choisir une offre</SectionTitle>
          <div className="flex items-center gap-3">
            {yearly && (
              <span className="font-medium text-emerald-600 text-xs dark:text-emerald-400">2 mois offerts</span>
            )}
            <Segmented
              label="Période de facturation"
              value={yearly ? "yearly" : "monthly"}
              onChange={(key) => setYearly(key === "yearly")}
              options={[
                { key: "monthly", label: "Mensuel" },
                { key: "yearly", label: "Annuel" },
              ]}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {Object.entries(PLANS).map(([key, plan]) => {
            const isCurrent = key === currentPlan;
            const isLoading = checkoutLoading === key;
            const isFree = !!plan.free;
            return (
              <div
                key={key}
                className={cn(
                  "flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-6",
                  isCurrent ? "border-primary ring-1 ring-primary" : "border-border/60",
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[1.0625rem] tracking-[-0.01em]">{plan.label}</p>
                    {isCurrent ? (
                      <Pill className="bg-primary/10 text-primary">Actuelle</Pill>
                    ) : (
                      plan.highlight && <Pill className="bg-foreground/5 text-foreground">Populaire</Pill>
                    )}
                  </div>
                  <p className="text-muted-foreground text-sm">{plan.subtitle}</p>
                </div>

                <div className="min-h-12">
                  {isFree ? (
                    <p className="font-semibold text-3xl tracking-[-0.03em]">Gratuit</p>
                  ) : (
                    <>
                      <p className="text-muted-foreground text-sm">
                        <span className="font-semibold text-3xl text-foreground tabular-nums tracking-[-0.03em]">
                          {yearly ? plan.yearly : plan.monthly} €
                        </span>{" "}
                        / {yearly ? "an" : "mois"}
                      </p>
                      {yearly && (
                        <p className="mt-0.5 font-medium text-emerald-600 text-xs dark:text-emerald-400">
                          Soit {Math.round(plan.yearly / 12)} € par mois · économisez {savings(plan)} %
                        </p>
                      )}
                    </>
                  )}
                </div>

                <ul className="flex flex-col gap-2 border-border/60 border-t pt-5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto">
                  {isCurrent ? (
                    <Button variant="outline" className="w-full rounded-full" disabled>
                      Offre actuelle
                    </Button>
                  ) : isFree ? (
                    <Button
                      variant="outline"
                      className="w-full rounded-full"
                      disabled={!!checkoutLoading}
                      onClick={() => handleCheckout(key)}
                    >
                      Passer à Standard
                    </Button>
                  ) : (
                    <Button
                      className="w-full rounded-full"
                      variant={plan.highlight ? "default" : "outline"}
                      disabled={isLoading || !!checkoutLoading}
                      onClick={() => handleCheckout(key)}
                    >
                      {isLoading && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                      Choisir {plan.label}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="px-1 text-muted-foreground text-xs">
          Paiement sécurisé par Stripe. Sans engagement : résiliable à tout moment depuis le portail.
        </p>
      </section>
    </div>
  );
}
