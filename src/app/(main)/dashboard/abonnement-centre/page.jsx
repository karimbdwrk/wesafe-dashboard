"use client";

import { useEffect, useState } from "react";

import { CheckCircle2, Mail } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { CENTER_PLANS, getCenterPlan, yearlyDiscount } from "@/constants/centerPlans";
import { supabase } from "@/lib/supabase/supabaseClient";

const SUPPORT_EMAIL = "support@wesafeapp.fr";

/** Ligne d'utilisation : « 2 / 3 sessions actives ». max null = illimité. */
function UsageRow({ label, used, max }) {
  const unlimited = max === null || max === undefined;
  const percent = unlimited ? 0 : Math.min(100, Math.round((used / Math.max(max, 1)) * 100));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {unlimited ? `${used} · illimité` : `${used} / ${max}`}
        </span>
      </div>
      {!unlimited && <Progress value={percent} aria-label={label} />}
    </div>
  );
}

/**
 * Abonnement d'un centre de formation. Les limites sont appliquées en base ;
 * l'achat en ligne arrive avec la phase W2 (Stripe).
 */
export default function CenterSubscriptionPage() {
  const [center, setCenter] = useState(null);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [yearly, setYearly] = useState(false);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setLoading(false);

      const [{ data: centerRow }, { data: usageRows, error }] = await Promise.all([
        supabase
          .from("training_centers")
          .select("id, name, status, subscription_status")
          .eq("id", user.id)
          .maybeSingle(),
        supabase.rpc("center_subscription_usage"),
      ]);
      if (error) toast.error("Impossible de charger l'utilisation de votre abonnement.");

      setCenter(centerRow);
      setUsage(Array.isArray(usageRows) ? usageRows[0] : usageRows);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  const currentKey = usage?.plan ?? center?.subscription_status ?? "center_standard";
  const current = getCenterPlan(currentKey);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-bold text-2xl tracking-tight">Abonnement</h1>
        <p className="text-muted-foreground text-sm">
          {center?.name ? `${center.name} · ` : ""}Les limites portent sur les sessions publiées en même temps, jamais
          sur les réservations.
        </p>
      </div>

      {/* Offre actuelle et utilisation */}
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-muted-foreground text-sm">Offre actuelle</p>
            <p className="font-bold text-xl">{current.label}</p>
          </div>
          {center?.status && center.status !== "verified" && (
            <Badge variant="outline">
              {center.status === "pending" ? "Centre en cours de vérification" : "Centre non vérifié"}
            </Badge>
          )}
        </div>
        {usage && (
          <div className="grid gap-4 sm:grid-cols-2">
            <UsageRow label="Sessions actives" used={usage.active_sessions} max={usage.max_sessions} />
            <UsageRow label="Formateurs rattachés" used={usage.active_trainers} max={usage.max_trainers} />
          </div>
        )}
      </div>

      {/* Offres */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-lg">Choisir une offre</h2>
          <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5">
            <span className={`font-medium text-sm ${yearly ? "text-muted-foreground" : "text-foreground"}`}>
              Mensuel
            </span>
            <Switch checked={yearly} onCheckedChange={setYearly} aria-label="Facturation annuelle" />
            <span className={`font-medium text-sm ${yearly ? "text-foreground" : "text-muted-foreground"}`}>
              Annuel
            </span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {CENTER_PLANS.map((plan) => {
            const isCurrent = plan.key === currentKey;
            const isFree = plan.priceMonthly === null;
            return (
              <div
                key={plan.key}
                className={`relative flex flex-col gap-4 rounded-xl border-2 bg-card p-5 ${
                  isCurrent ? "border-primary" : "border-border"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-base">{plan.label}</p>
                    <p className="text-muted-foreground text-xs">{plan.subtitle}</p>
                  </div>
                  {isCurrent && <Badge variant="outline">Actuelle</Badge>}
                </div>

                {isFree ? (
                  <p className="font-bold text-xl">Gratuit</p>
                ) : yearly ? (
                  <div>
                    <p className="text-muted-foreground text-sm">
                      <span className="font-bold text-foreground text-xl">{plan.priceYearly} €</span> / an
                    </p>
                    <p className="text-muted-foreground text-xs">Économisez {yearlyDiscount(plan)} %</p>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    <span className="font-bold text-foreground text-xl">{plan.priceMonthly} €</span> / mois
                  </p>
                )}

                <ul className="flex flex-col gap-1.5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-green-500" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto">
                  {isCurrent ? (
                    <Button variant="outline" className="w-full" disabled>
                      Offre actuelle
                    </Button>
                  ) : isFree ? null : (
                    <Button variant="outline" className="w-full" asChild>
                      <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Offre ${plan.label} centre`)}`}>
                        <Mail className="mr-1.5 size-3.5" aria-hidden="true" />
                        Nous contacter
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-muted-foreground text-xs">
          Le paiement en ligne des offres centres arrive bientôt. En attendant, contactez-nous pour changer
          d&apos;offre.
        </p>
      </section>
    </div>
  );
}
