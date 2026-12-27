"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { Check, CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { PaymentHistory } from "@/app/(main)/dashboard/_components/payment-history";
import { PlanChangeDialog, ScheduledChange, usePlanStatus } from "@/app/(main)/dashboard/_components/plan-change";
import {
  Meter,
  PageHeader,
  PageSkeleton,
  Pill,
  SectionTitle,
  Segmented,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { CENTER_PLANS, getCenterPlan, yearlyFreeMonthsOf } from "@/constants/centerPlans";
import { euros, ttcOf } from "@/lib/billing/format";
import { awaitPayment, takePaymentStart } from "@/lib/billing/payment-return";
import { useStartCheckout } from "@/lib/billing/start-checkout";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/** Ligne d'utilisation : « 2 / 3 sessions actives ». max null = illimité. */
function UsageRow({ label, used, max }) {
  const unlimited = max === null || max === undefined;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {unlimited ? `${used} · illimité` : `${used} / ${max}`}
        </span>
      </div>
      {!unlimited && <Meter value={used} max={max} label={label} />}
    </div>
  );
}

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/**
 * Abonnement d'un centre de formation. Les limites sont appliquées en base ;
 * le paiement passe par Stripe (routes /api/stripe/center-*), le webhook met à
 * jour training_centers.subscription_status.
 */
export default function CenterSubscriptionPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [center, setCenter] = useState(null);
  const [usage, setUsage] = useState(null);
  const [billing, setBilling] = useState(null);
  const [loading, setLoading] = useState(true);
  const [yearly, setYearly] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [changeTarget, setChangeTarget] = useState(null);
  const startCheckout = useStartCheckout();
  const { status: planInfo, reload: reloadPlan } = usePlanStatus(
    "center",
    center?.id,
    !!billing?.stripe_subscription_id,
  );

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return setLoading(false);

    const [{ data: centerRow }, { data: usageRows, error }, { data: billingRow }] = await Promise.all([
      supabase.from("training_centers").select("id, name, status, subscription_status").eq("id", user.id).maybeSingle(),
      supabase.rpc("center_subscription_usage"),
      // Absente tant que la migration de facturation n'est pas appliquée : on ignore l'erreur.
      supabase
        .from("training_center_billing")
        .select("stripe_subscription_id, billing_cycle, current_period_end, cancel_at_period_end")
        .eq("center_id", user.id)
        .maybeSingle(),
    ]);
    if (error) toast.error("Impossible de charger l'utilisation de votre abonnement.");

    setCenter(centerRow);
    setUsage(Array.isArray(usageRows) ? usageRows[0] : usageRows);
    setBilling(billingRow ?? null);
    setLoading(false);
    return { center: centerRow };
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Retour du paiement : le webhook Stripe arrive souvent après la redirection, on relit
  // jusqu'à voir la nouvelle offre (sans dépendre de l'URL, nettoyée aussitôt)
  const alive = useRef(true);
  const returnHandled = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (searchParams.get("success") === "true" && !returnHandled.current) {
      returnHandled.current = true;
      const plan = searchParams.get("plan");
      takePaymentStart();
      router.replace("/dashboard/abonnement-centre");
      awaitPayment({
        pending: "Paiement reçu : activation de votre offre…",
        success: `Offre ${getCenterPlan(plan).label} activée.`,
        slow: "Paiement reçu. L'activation prend un peu plus de temps : elle apparaîtra ici dans quelques minutes.",
        read: load,
        isDone: (r) => !plan || r?.center?.subscription_status === plan,
        alive: () => alive.current,
      });
      return;
    }
    if (searchParams.get("cancelled") === "true") {
      toast.info("Paiement annulé.");
      router.replace("/dashboard/abonnement-centre");
    }
  }, [searchParams, router, load]);

  async function redirectTo(url, body) {
    const res = await postWithAuth(url, body);
    const data = await res.json().catch(() => ({}));
    if (data.url) {
      window.location.href = data.url;
      return true;
    }
    toast.error(data.error ?? "Une erreur est survenue, réessayez.");
    return false;
  }

  async function handleCheckout(planKey) {
    if (!center?.id) return;
    setCheckoutLoading(planKey);
    const opened = await startCheckout(
      "/api/stripe/center-checkout",
      { centerId: center.id, planKey, cycle: yearly ? "yearly" : "monthly" },
      { title: "Abonnement de votre centre" },
    );
    if (!opened) setCheckoutLoading(null);
  }

  async function handlePortal() {
    if (!center?.id) return;
    setPortalLoading(true);
    const ok = await redirectTo("/api/stripe/center-portal", { centerId: center.id });
    if (!ok) setPortalLoading(false);
  }

  // Changement d'offre confirmé dans la fenêtre : immédiat (relu jusqu'à voir la nouvelle
  // offre) ou programmé à l'échéance
  function handleChanged({ mode, plan, date }) {
    reloadPlan();
    if (mode === "later") {
      toast.success(`Changement programmé le ${formatDate(date * 1000)}.`);
      return;
    }
    awaitPayment({
      pending: "Paiement reçu : changement de votre offre…",
      success: `Offre ${getCenterPlan(plan).label} activée.`,
      slow: "Paiement en cours de traitement : votre nouvelle offre apparaîtra ici dans quelques minutes.",
      read: load,
      isDone: (r) => r?.center?.subscription_status === plan,
      alive: () => alive.current,
    });
  }

  if (loading) return <PageSkeleton />;

  const currentKey = usage?.plan ?? center?.subscription_status ?? "center_standard";
  const current = getCenterPlan(currentKey);
  const hasSubscription = !!billing?.stripe_subscription_id;
  const currentCycle = planInfo?.cycle ?? billing?.billing_cycle ?? null;
  const shownCycle = yearly ? "yearly" : "monthly";

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Abonnement"
        description="Les limites portent sur les sessions publiées en même temps, jamais sur les réservations."
        meta={
          center?.status &&
          center.status !== "verified" && (
            <Pill className="bg-amber-500/10 text-amber-700 dark:text-amber-300">
              {center.status === "pending" ? "Centre en cours de vérification" : "Centre non vérifié"}
            </Pill>
          )
        }
      />

      {/* Offre actuelle et utilisation */}
      <section className="grid gap-6 rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-10">
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-muted-foreground text-sm">Offre actuelle</p>
            <p className="mt-0.5 font-semibold text-2xl tracking-[-0.02em]">
              {current.label}
              {hasSubscription && billing.billing_cycle && (
                <span className="ml-2 font-normal text-base text-muted-foreground tracking-normal">
                  {billing.billing_cycle === "yearly" ? "annuel" : "mensuel"}
                </span>
              )}
            </p>
            {hasSubscription && billing.current_period_end && (
              <p className="mt-1 text-muted-foreground text-sm">
                {billing.cancel_at_period_end ? "Se termine le " : "Renouvellement le "}
                {formatDate(billing.current_period_end)}
              </p>
            )}
          </div>
          <ScheduledChange
            account="center"
            accountId={center?.id}
            scheduled={planInfo?.scheduled}
            labelOf={(k) => getCenterPlan(k).label}
            onCancelled={reloadPlan}
          />
          {billing && (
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
              {hasSubscription ? "Gérer mon abonnement" : "Mes factures"}
            </Button>
          )}
        </div>
        {usage && (
          <div className="flex flex-col justify-center gap-5">
            <UsageRow label="Sessions actives" used={usage.active_sessions} max={usage.max_sessions} />
            <UsageRow label="Formateurs rattachés" used={usage.active_trainers} max={usage.max_trainers} />
          </div>
        )}
      </section>

      {/* Offres */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Choisir une offre</SectionTitle>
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

        <div className="grid gap-4 md:grid-cols-3">
          {CENTER_PLANS.map((plan) => {
            const isCurrent = plan.key === currentKey;
            const isFree = plan.priceMonthly === null;
            // Même offre, autre périodicité : changement possible (mensuel ↔ annuel)
            const isExact = isCurrent && (isFree || !hasSubscription || !currentCycle || currentCycle === shownCycle);
            return (
              <div
                key={plan.key}
                className={cn(
                  "relative flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-6",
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
                          {euros(yearly ? plan.priceYearly : plan.priceMonthly)}
                        </span>{" "}
                        HT / {yearly ? "an" : "mois"}
                      </p>
                      <p className="mt-0.5 text-muted-foreground text-xs">
                        {ttcOf(yearly ? plan.priceYearly : plan.priceMonthly)}
                        {yearly && (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            {" "}
                            · {yearlyFreeMonthsOf(plan)} mois offerts
                          </span>
                        )}
                      </p>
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
                  {isExact ? (
                    <Button variant="outline" className="w-full rounded-full" disabled>
                      Offre actuelle
                    </Button>
                  ) : isFree ? (
                    hasSubscription && (
                      <Button
                        variant="outline"
                        className="w-full rounded-full"
                        onClick={handlePortal}
                        disabled={portalLoading}
                      >
                        Résilier mon abonnement
                      </Button>
                    )
                  ) : hasSubscription ? (
                    <Button
                      variant={plan.highlight && !isCurrent ? "default" : "outline"}
                      className="w-full rounded-full"
                      onClick={() => setChangeTarget({ plan: plan.key, cycle: shownCycle })}
                    >
                      {isCurrent
                        ? shownCycle === "yearly"
                          ? "Passer à l'annuel"
                          : "Passer au mensuel"
                        : `Passer à ${plan.label}`}
                    </Button>
                  ) : (
                    <Button
                      className="w-full rounded-full"
                      variant={plan.highlight ? "default" : "outline"}
                      onClick={() => handleCheckout(plan.key)}
                      disabled={checkoutLoading !== null}
                    >
                      {checkoutLoading === plan.key && (
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
                      )}
                      Choisir {plan.label}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="px-1 text-muted-foreground text-xs">
          Prix hors taxes, TVA 20 % en sus. Paiement sécurisé par Stripe. Sans engagement : résiliable à tout moment,
          l&apos;offre reste active jusqu&apos;à la fin de la période payée. Passage à une offre supérieure immédiat (au
          prorata) ; offre inférieure ou passage au mensuel à la fin de la période payée.
        </p>
      </section>

      {center?.id && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Historique des paiements</SectionTitle>
          <PaymentHistory account="center" accountId={center.id} refreshKey={currentKey} />
        </section>
      )}

      <PlanChangeDialog
        account="center"
        accountId={center?.id}
        target={changeTarget}
        labelOf={(k) => getCenterPlan(k).label}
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
