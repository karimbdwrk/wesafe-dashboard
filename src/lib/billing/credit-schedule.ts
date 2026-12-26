// Calendrier des crédits Last Minute mensuels d'un abonnement Premium (pur, testé
// par credit-schedule.test.ts). Utilisé par le webhook Stripe (company-billing.ts).
//
//   invoice      Premium mensuel payé : 5 crédits à chaque facture payée (invoice.paid),
//                pour la période de l'abonnement en cours.
//   anniversary  Premium annuel ou mois offerts (période d'essai) : Stripe ne facture pas
//                chaque mois, la base remet 5 crédits à chaque date anniversaire mensuelle
//                (tâche horaire credit_maintenance) ; départ = début de l'abonnement ou
//                de la période offerte.

export type CreditMode = "invoice" | "anniversary";

export interface SubscriptionLike {
  status: string;
  billing_cycle_anchor: number;
  start_date: number;
  trial_start?: number | null;
  items: { data: { current_period_start?: number; current_period_end?: number }[] };
}

export interface CreditSchedule {
  creditMode: CreditMode;
  /** Départ des mois d'abonnement (ISO). */
  anchor: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
}

const iso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);

export function creditScheduleOf(sub: SubscriptionLike, cycle: "monthly" | "yearly"): CreditSchedule {
  const item = sub.items.data[0];
  const trialing = sub.status === "trialing";
  const creditMode: CreditMode = trialing || cycle === "yearly" ? "anniversary" : "invoice";
  const anchorSeconds = trialing ? (sub.trial_start ?? sub.start_date) : sub.billing_cycle_anchor || sub.start_date;
  return {
    creditMode,
    anchor: iso(anchorSeconds) as string,
    currentPeriodStart: iso(item?.current_period_start),
    currentPeriodEnd: iso(item?.current_period_end),
  };
}
