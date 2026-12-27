"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { Check, CreditCard, Loader2, Minus, Plus, Zap } from "lucide-react";
import { toast } from "sonner";

import { CreditTokens } from "@/app/(main)/dashboard/_components/credit-tokens";
import { PaymentHistory } from "@/app/(main)/dashboard/_components/payment-history";
import { PlanChangeDialog, ScheduledChange, usePlanStatus } from "@/app/(main)/dashboard/_components/plan-change";
import { PageHeader, PageSkeleton, Pill, SectionTitle, Segmented } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { euros, ht, ttcOf } from "@/lib/billing/format";
import { awaitPayment, paymentRecorded, takePaymentStart } from "@/lib/billing/payment-return";
import { COMPANY_PLANS, LAST_MINUTE, yearlyFreeMonths } from "@/lib/billing/plans";
import { useStartCheckout } from "@/lib/billing/start-checkout";
import { COMPANY_PLAN_FEATURES, COMPANY_PLAN_INTRO } from "@/lib/pricing-data";
import { logActivity } from "@/lib/supabase/activity";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/** Formules (prix HT de la grille src/lib/billing/plans.ts ; TTC calculé). */
const SUBTITLES = {
  standard: "Pour démarrer",
  standard_plus: "Pour recruter régulièrement",
  premium: "Pour recruter sans limite",
};
const PLANS = Object.fromEntries(
  Object.values(COMPANY_PLANS).map((p) => [
    p.key,
    {
      label: p.label,
      subtitle: SUBTITLES[p.key],
      free: p.monthlyHT === 0,
      monthly: p.monthlyHT,
      yearly: p.yearlyHT,
      intro: COMPANY_PLAN_INTRO[p.key],
      features: COMPANY_PLAN_FEATURES[p.key],
      highlight: p.popular,
    },
  ]),
);
const FREE_MONTHS = yearlyFreeMonths(COMPANY_PLANS.premium);
const PACK = LAST_MINUTE.pack;

const SOURCE_LABEL = {
  monthly_premium: () => "inclus dans Premium ce mois-ci",
  purchase: (n) => `acheté${n > 1 ? "s" : ""}`,
  admin_grant: (n) => `offert${n > 1 ? "s" : ""}`,
};
const longDate = (unix) =>
  new Date(unix * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const fullDate = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Crédits regroupés par origine et échéance, dans l'ordre où ils sont utilisés (échéance la plus proche d'abord). */
function creditGroups(lots) {
  const groups = new Map();
  for (const l of lots) {
    const key = `${l.source}|${l.expires_at ? l.expires_at.slice(0, 10) : ""}`;
    const g = groups.get(key) ?? { source: l.source, expires: l.expires_at, count: 0 };
    g.count += l.remaining;
    groups.set(key, g);
  }
  return [...groups.values()].sort(
    (a, b) =>
      (a.expires ? 0 : 1) - (b.expires ? 0 : 1) || String(a.expires ?? "").localeCompare(String(b.expires ?? "")),
  );
}

/** Lots de crédits encore utilisables (registre des crédits, lecture par l'entreprise elle-même). */
async function fetchCreditLots(companyId) {
  const { data, error } = await supabase
    .from("credit_grants")
    .select("id, source, remaining, expires_at")
    .eq("company_id", companyId)
    .is("expired_at", null)
    .is("revoked_at", null)
    .gt("remaining", 0)
    .order("expires_at", { ascending: true, nullsFirst: false });
  if (error) return [];
  const now = Date.now();
  return (data ?? []).filter((g) => !g.expires_at || new Date(g.expires_at).getTime() > now);
}

export default function BillingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [yearly, setYearly] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [creditsLoading, setCreditsLoading] = useState(null); // "pack" | "unit"
  const [units, setUnits] = useState(1);
  const [lots, setLots] = useState([]);
  const startCheckout = useStartCheckout();
  const [changeTarget, setChangeTarget] = useState(null);
  const hasPaidPlan = !!company?.subscription_status && company.subscription_status !== "standard";
  const { status: planInfo, reload: reloadPlan } = usePlanStatus("company", company?.id, hasPaidPlan);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return null;
    }
    const { data } = await supabase
      .from("companies")
      .select("id, name, subscription_status, stripe_customer_id, last_minute_credits")
      .eq("id", user.id)
      .maybeSingle();
    setCompany(data);
    if (data) setLots(await fetchCreditLots(data.id));
    setLoading(false);
    return data;
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Retour du paiement : le webhook Stripe arrive souvent après la redirection, on relit
  // jusqu'à voir la nouvelle formule ou les crédits (sans dépendre de l'URL, nettoyée aussitôt)
  const alive = useRef(true);
  const returnHandled = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    const subscribed = searchParams.get("success") === "true";
    const credits = searchParams.get("credits_success") === "true";
    if ((subscribed || credits) && !returnHandled.current) {
      returnHandled.current = true;
      const plan = searchParams.get("plan");
      const since = takePaymentStart();
      router.replace("/dashboard/billing");
      awaitPayment(
        subscribed
          ? {
              pending: "Paiement reçu : activation de votre abonnement…",
              success: COMPANY_PLANS[plan] ? `Abonnement ${COMPANY_PLANS[plan].label} activé.` : "Abonnement activé.",
              slow: "Paiement reçu. L'activation prend un peu plus de temps : elle apparaîtra ici dans quelques minutes.",
              read: load,
              isDone: (c) => !plan || c?.subscription_status === plan,
              alive: () => alive.current,
            }
          : {
              pending: "Paiement reçu : ajout de vos crédits Last Minute…",
              success: "Vos crédits Last Minute sont disponibles.",
              slow: "Paiement reçu. Vos crédits apparaîtront ici dans quelques minutes.",
              read: async () => {
                const c = await load();
                return c && (await paymentRecorded(c.id, "payment_intent.succeeded", since));
              },
              isDone: Boolean,
              alive: () => alive.current,
            },
      );
      return;
    }
    if (searchParams.get("cancelled") === "true") {
      toast.info("Paiement annulé.");
      router.replace("/dashboard/billing");
    }
  }, [searchParams, router, load]);

  async function handleCheckout(planKey) {
    if (!company?.id) return;
    setCheckoutLoading(planKey);
    logActivity(company.id, "subscription_checkout_start", { planKey, cycle: yearly ? "yearly" : "monthly" });
    const opened = await startCheckout(
      "/api/stripe/create-checkout-session",
      { companyId: company.id, planKey, cycle: yearly ? "yearly" : "monthly" },
      { title: "Souscrire à votre formule" },
    );
    if (!opened) setCheckoutLoading(null);
  }

  async function handleBuyCredits(kind) {
    if (!company?.id) return;
    setCreditsLoading(kind);
    logActivity(company.id, "credits_purchase_start", { kind, quantity: kind === "unit" ? units : PACK.credits });
    const opened = await startCheckout(
      "/api/stripe/buy-credits",
      { companyId: company.id, kind, quantity: kind === "unit" ? units : 1 },
      { title: "Acheter des crédits Last Minute" },
    );
    if (!opened) setCreditsLoading(null);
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

  // Changement d'offre confirmé dans la fenêtre : immédiat (relu jusqu'à voir la nouvelle
  // formule) ou programmé à l'échéance
  function handleChanged({ mode, plan, date }) {
    reloadPlan();
    if (mode === "later") {
      toast.success(`Changement programmé le ${longDate(date)}.`);
      return;
    }
    awaitPayment({
      pending: "Paiement reçu : changement de votre formule…",
      success: `Formule ${COMPANY_PLANS[plan]?.label ?? plan} activée.`,
      slow: "Paiement en cours de traitement : votre nouvelle formule apparaîtra ici dans quelques minutes.",
      read: load,
      isDone: (c) => c?.subscription_status === plan,
      alive: () => alive.current,
    });
  }

  if (loading) return <PageSkeleton />;

  const currentPlan = company?.subscription_status ?? "standard";
  const hasStripeCustomer = !!company?.stripe_customer_id;
  const credits = company?.last_minute_credits ?? 0;
  const hasSubscription = currentPlan !== "standard";
  const currentCycle = planInfo?.cycle ?? null;
  const shownCycle = yearly ? "yearly" : "monthly";
  const groups = creditGroups(lots);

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
                {planInfo?.periodEnd &&
                  `${planInfo.cycle === "yearly" ? "Annuel" : "Mensuel"} · ${
                    planInfo.cancelAtPeriodEnd ? "se termine" : "renouvellement"
                  } le ${longDate(planInfo.periodEnd)}. `}
                Factures, carte et résiliation : « Gérer mon abonnement ».
              </p>
            )}
          </div>
          <ScheduledChange
            account="company"
            accountId={company?.id}
            scheduled={planInfo?.scheduled}
            labelOf={(k) => PLANS[k]?.label ?? k}
            onCancelled={reloadPlan}
          />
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
              <p className="mt-1 text-muted-foreground text-sm">1 crédit = 1 annonce Last Minute, mise en avant.</p>
              {groups.length > 0 && (
                <ul className="mt-2 flex flex-col gap-0.5 text-muted-foreground text-xs">
                  {groups.map((g) => (
                    <li key={`${g.source}-${g.expires ?? ""}`}>
                      <span className="font-medium text-foreground tabular-nums">{g.count}</span>{" "}
                      {SOURCE_LABEL[g.source]?.(g.count) ?? g.source} ·{" "}
                      {g.expires
                        ? `valable${g.count > 1 ? "s" : ""} jusqu'au ${fullDate(g.expires)}`
                        : "sans date limite"}
                    </li>
                  ))}
                  {groups.length > 1 && (
                    <li className="mt-0.5">Ceux qui expirent en premier sont utilisés en premier.</li>
                  )}
                </ul>
              )}
              {COMPANY_PLANS[currentPlan]?.monthlyLastMinuteCredits > 0 && (
                <p className="mt-1 text-muted-foreground text-xs">
                  {`Votre formule inclut ${COMPANY_PLANS[currentPlan].monthlyLastMinuteCredits} crédits chaque mois, remis à ${COMPANY_PLANS[currentPlan].monthlyLastMinuteCredits} au début de chaque mois d'abonnement et utilisés en premier.`}
                </p>
              )}
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Zap className="size-[1.125rem]" aria-hidden="true" />
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 p-3">
              <div className="text-sm">
                <p className="font-medium">
                  Pack de {PACK.credits} crédits · {ht(PACK.priceHT)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {ttcOf(PACK.priceHT)} · {euros(PACK.priceHT / PACK.credits)} HT le crédit, valables{" "}
                  {LAST_MINUTE.purchaseValidityMonths} mois
                </p>
              </div>
              <Button
                size="sm"
                className="rounded-full"
                disabled={!!creditsLoading}
                onClick={() => handleBuyCredits("pack")}
              >
                {creditsLoading === "pack" && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                Acheter le pack
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 p-3">
              <div className="text-sm">
                <p className="font-medium">À l&apos;unité · {ht(LAST_MINUTE.unitHT)} le crédit</p>
                <p className="text-muted-foreground text-xs">
                  {units} crédit{units > 1 ? "s" : ""} : {ht(LAST_MINUTE.unitHT * units)} (
                  {ttcOf(LAST_MINUTE.unitHT * units)})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-full border border-border/60 bg-background">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-full"
                    aria-label="Un crédit de moins"
                    disabled={units <= 1}
                    onClick={() => setUnits((n) => Math.max(1, n - 1))}
                  >
                    <Minus className="size-3.5" aria-hidden="true" />
                  </Button>
                  <span className="w-6 text-center font-medium text-sm tabular-nums" aria-live="polite">
                    {units}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-full"
                    aria-label="Un crédit de plus"
                    disabled={units >= LAST_MINUTE.maxUnitsPerPurchase}
                    onClick={() => setUnits((n) => Math.min(LAST_MINUTE.maxUnitsPerPurchase, n + 1))}
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  disabled={!!creditsLoading}
                  onClick={() => handleBuyCredits("unit")}
                >
                  {creditsLoading === "unit" && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                  Acheter
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Offres */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Choisir une offre</SectionTitle>
          <div className="flex items-center gap-3">
            {yearly && (
              <span className="font-medium text-emerald-600 text-xs dark:text-emerald-400">
                {FREE_MONTHS} mois offerts
              </span>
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
            // Même formule, autre périodicité : changement possible (mensuel ↔ annuel)
            const isExact = isCurrent && (!!plan.free || !currentCycle || currentCycle === shownCycle);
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
                          {euros(yearly ? plan.yearly : plan.monthly)}
                        </span>{" "}
                        HT / {yearly ? "an" : "mois"}
                      </p>
                      <p className="mt-0.5 text-muted-foreground text-xs">
                        {ttcOf(yearly ? plan.yearly : plan.monthly)}
                        {yearly && (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            {" "}
                            · soit {euros(Math.round((plan.yearly / 12) * 100) / 100)} HT par mois
                          </span>
                        )}
                      </p>
                    </>
                  )}
                </div>

                <ul className="flex flex-col gap-2 border-border/60 border-t pt-5">
                  {plan.intro && <li className="font-medium text-[0.8125rem] text-foreground">{plan.intro}</li>}
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto">
                  {isExact ? (
                    <Button variant="outline" className="w-full rounded-full" disabled>
                      Offre actuelle
                    </Button>
                  ) : hasSubscription && isFree ? (
                    <Button
                      variant="outline"
                      className="w-full rounded-full"
                      disabled={portalLoading || !hasStripeCustomer}
                      onClick={handlePortal}
                    >
                      Résilier dans le portail
                    </Button>
                  ) : hasSubscription ? (
                    <Button
                      variant={plan.highlight && !isCurrent ? "default" : "outline"}
                      className="w-full rounded-full"
                      disabled={!hasStripeCustomer}
                      onClick={() => setChangeTarget({ plan: key, cycle: shownCycle })}
                    >
                      {isCurrent
                        ? shownCycle === "yearly"
                          ? "Passer à l'annuel"
                          : "Passer au mensuel"
                        : `Passer à ${plan.label}`}
                    </Button>
                  ) : isFree ? null : (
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
          Prix hors taxes, TVA 20 % en sus. Paiement sécurisé par Stripe. Sans engagement : résiliable à tout moment
          depuis « Gérer mon abonnement ». Passage à une formule supérieure immédiat (au prorata) ; formule inférieure,
          passage au mensuel ou résiliation à la fin de la période payée.
        </p>
      </section>

      {company?.id && (
        <CreditTokens
          companyId={company.id}
          refreshKey={`${currentPlan}-${credits}`}
          heading={<SectionTitle>Mes crédits Last Minute</SectionTitle>}
        />
      )}

      {company?.id && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Historique des paiements</SectionTitle>
          <PaymentHistory account="company" accountId={company.id} refreshKey={`${currentPlan}-${credits}`} />
        </section>
      )}

      <PlanChangeDialog
        account="company"
        accountId={company?.id}
        target={changeTarget}
        labelOf={(k) => PLANS[k]?.label ?? k}
        onOpenChange={(o) => !o && setChangeTarget(null)}
        onDone={handleChanged}
        onPortal={() => {
          setChangeTarget(null);
          handlePortal();
        }}
      />
    </div>
  );
}
