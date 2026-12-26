"use client";

import { useState } from "react";

import Link from "next/link";

import { ArrowRight, CheckCircle2, Star, XCircle } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { LandingTabs } from "@/components/landing/landing-tabs";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { spring } from "@/components/landing/motion/springs";
import { Button } from "@/components/ui/button";
import { CENTER_PLANS, yearlyFreeMonthsOf } from "@/constants/centerPlans";
import { euros, ht, ttcOf } from "@/lib/billing/format";
import { PLANS } from "@/lib/pricing-data";
import { cn } from "@/lib/utils";

type Card = {
  name: string;
  /** Prix HT (0 = gratuit) ; TTC calculé à l'affichage. */
  monthlyHT: number;
  yearlyHT: number;
  freeMonths: number;
  highlight?: boolean;
  badge?: string | null;
  features: { label: string; ok: boolean }[];
  cta: string;
  href: string;
};

const COMPANY_CARDS: Card[] = PLANS.map((p) => ({
  name: p.name,
  monthlyHT: p.monthlyHT,
  yearlyHT: p.yearlyHT,
  freeMonths: p.freeMonths,
  highlight: p.highlight,
  badge: p.badge,
  // Chaque formule ne liste que ce qu'elle ajoute à la précédente (lib/pricing-data)
  features: p.features.map((f) => ({ label: f.label, ok: f.ok })),
  cta: p.cta,
  href: p.ctaHref,
}));

const CENTER_CARDS: Card[] = CENTER_PLANS.map((p, i) => ({
  name: p.label,
  monthlyHT: p.priceMonthly ?? 0,
  yearlyHT: p.priceYearly ?? 0,
  freeMonths: yearlyFreeMonthsOf(p),
  highlight: p.highlight,
  badge: p.highlight ? "Le plus choisi" : null,
  features: [
    ...(i > 0 ? [{ label: `Tout ${CENTER_PLANS[i - 1].label}, plus :`, ok: true }] : []),
    ...p.features.filter((f) => !/^Tous les avantages/.test(f)).map((label) => ({ label, ok: true })),
  ].slice(0, 7),
  cta: p.priceMonthly ? `Choisir ${p.label}` : "Inscrire mon centre",
  href: p.priceMonthly ? "/auth/login?next=%2Fdashboard%2Fabonnement-centre" : "/auth/register?role=center",
}));

const CANDIDATE_POINTS = [
  "Profil et documents vérifiés",
  "Candidatures aux offres et missions Last Minute",
  "QR code personnel",
  "Messagerie et contrats signés dans l'app",
  "Réservation de formations",
  "Rappels avant l'échéance de vos cartes",
];

const TABS = [
  { key: "candidates", label: "Candidats" },
  { key: "companies", label: "Entreprises" },
  { key: "centers", label: "Centres" },
];

function PlanCard({ plan }: { plan: Card }) {
  return (
    <div
      className={cn(
        "relative flex h-full flex-col gap-5 rounded-[24px] p-7",
        plan.highlight
          ? "border-2 border-primary bg-card shadow-[0_20px_50px_-20px_var(--brand-glow)]"
          : "border border-border/70 bg-card",
      )}
    >
      {plan.badge && (
        <div className="-top-3 -translate-x-1/2 absolute left-1/2">
          <span className="inline-flex items-center gap-1 rounded-full bg-linear-to-r from-primary to-brand-secondary px-3 py-0.5 font-bold text-primary-foreground text-xs">
            <Star className="h-3 w-3" aria-hidden="true" />
            {plan.badge}
          </span>
        </div>
      )}
      <div>
        <p className="mb-2 text-eyebrow text-muted-foreground">{plan.name}</p>
        <div className="mb-1 flex items-end gap-1">
          <span className="font-(family-name:--font-heading) font-bold text-[2.5rem] text-foreground leading-none tracking-[-0.03em] tabular-nums">
            {euros(plan.monthlyHT)}
          </span>
          {plan.monthlyHT > 0 && <span className="mb-0.5 text-muted-foreground text-sm">HT/mois</span>}
        </div>
        <p className="mt-2 text-muted-foreground text-xs tracking-[0.005em]">
          {plan.monthlyHT > 0
            ? `soit ${ttcOf(plan.monthlyHT)} · ou ${ht(plan.yearlyHT)}/an, ${plan.freeMonths} mois offerts`
            : "Sans engagement · Gratuit pour toujours"}
        </p>
      </div>

      <ul className="flex-1 space-y-2.5">
        {plan.features.map((f) => (
          <li key={f.label} className="flex items-start gap-2 text-sm">
            {f.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-border" aria-label="Non inclus" />
            )}
            <span className={f.ok ? "text-muted-foreground" : "text-muted-foreground/50"}>{f.label}</span>
          </li>
        ))}
      </ul>

      <Press className="flex w-full">
        <Button
          asChild
          variant={plan.highlight ? "default" : "outline"}
          className={cn(
            "h-11 w-full rounded-[16px] font-semibold tracking-[-0.01em]",
            plan.highlight && "bg-linear-to-r from-primary to-brand-secondary text-primary-foreground",
          )}
        >
          <Link href={plan.href}>{plan.cta}</Link>
        </Button>
      </Press>
    </div>
  );
}

export function PricingSection() {
  const [tab, setTab] = useState("companies");
  const reduce = useReducedMotion();

  return (
    <section id="tarifs" className="relative scroll-mt-20 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <p className="text-eyebrow text-primary">Tarifs</p>
          <h2 className="mt-4 text-title text-foreground">Gratuit pour commencer, pour tout le monde</h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Toujours gratuit pour les candidats. Entreprises et centres démarrent gratuitement et passent à la formule
            supérieure quand ils en ont besoin.
          </p>
          <LandingTabs
            className="mt-8"
            label="Formules"
            panelId="pricing-panel"
            value={tab}
            onChange={setTab}
            options={TABS}
          />
        </Reveal>

        <div id="pricing-panel" role="tabpanel" className="mt-14">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={spring.ui}
            >
              {tab === "candidates" ? (
                <div className="mx-auto grid max-w-4xl overflow-hidden rounded-[24px] border border-border/70 bg-card md:grid-cols-[0.9fr_1.1fr]">
                  <div className="flex flex-col justify-center gap-3 bg-linear-to-br from-primary/[0.08] to-brand-accent/[0.05] p-8 md:p-10">
                    <p className="text-eyebrow text-muted-foreground">Candidats</p>
                    <p className="font-(family-name:--font-heading) font-bold text-[3rem] text-foreground leading-none tracking-[-0.03em]">
                      0 €
                    </p>
                    <p className="text-muted-foreground text-sm">Gratuit, pour toujours. Sans carte bancaire.</p>
                    <AppStoreBadges height={40} className="mt-3" />
                  </div>
                  <ul className="grid gap-3 p-8 sm:grid-cols-2 md:p-10">
                    {CANDIDATE_POINTS.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-muted-foreground text-sm">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
                  {(tab === "companies" ? COMPANY_CARDS : CENTER_CARDS).map((plan) => (
                    <PlanCard key={plan.name} plan={plan} />
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-10 text-center">
          <Press>
            <Link
              href={tab === "centers" ? "/tarifs#centres" : "/tarifs"}
              className="inline-flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
            >
              Voir le détail des formules et des options
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Press>
        </div>
      </div>
    </section>
  );
}
