"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ArrowRight, Check, Minus } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { FaqAccordion } from "@/components/landing/faq-accordion";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { spring } from "@/components/landing/motion/springs";
import { CENTER_PLANS, yearlyFreeMonthsOf } from "@/constants/centerPlans";
import { euros, ttcOf } from "@/lib/billing/format";
import {
  ADD_ONS,
  COMPANY_COMPARE,
  COMPANY_PLAN_FEATURES,
  COMPANY_PLAN_INTRO,
  FAQ_GROUPS,
  PLANS,
} from "@/lib/pricing-data";
import { cn } from "@/lib/utils";

const AUDIENCES = [
  { key: "entreprises", label: "Entreprises" },
  { key: "centres", label: "Centres de formation" },
];

const BILLING = [
  { key: "monthly", label: "Mensuel" },
  { key: "yearly", label: "Annuel" },
];

/* ─── Entreprises : chaque formule n'affiche que ce qu'elle ajoute à la précédente ─── */

const COMPANY_PLANS = PLANS.map((plan) => ({
  key: plan.key,
  name: plan.name,
  monthly: plan.monthlyHT,
  yearly: plan.yearlyHT,
  freeMonths: plan.freeMonths,
  highlight: plan.highlight,
  badge: plan.badge,
  tagline: COMPANY_PLAN_INTRO[plan.key] ?? "Pour commencer à recruter :",
  features: COMPANY_PLAN_FEATURES[plan.key],
  cta: plan.cta,
  href: plan.ctaHref,
}));

/* ─── Centres : même présentation, d'après CENTER_PLANS (limites appliquées en base) ─── */

const CENTER_CARDS = CENTER_PLANS.map((plan, i) => ({
  key: plan.key,
  name: plan.label,
  monthly: plan.priceMonthly ?? 0,
  yearly: plan.priceYearly ?? 0,
  freeMonths: yearlyFreeMonthsOf(plan),
  highlight: plan.highlight,
  badge: plan.highlight ? "Le plus choisi" : null,
  tagline: i === 0 ? `${plan.subtitle} :` : `Tout ${CENTER_PLANS[i - 1].label}, plus :`,
  features: plan.features.filter((f) => !/^Tous les avantages/.test(f)),
  cta: plan.priceMonthly ? `Passer à ${plan.label}` : "Inscrire mon centre",
  href: plan.priceMonthly ? "/auth/login?next=%2Fdashboard%2Fabonnement-centre" : "/auth/register?role=center",
}));

const CENTER_ROWS = [
  { label: "Sessions publiées en même temps", values: ["3", "15", "Illimitées"] },
  { label: "Formateurs rattachés", values: ["3", "15", "Illimités"] },
  { label: "Réservations", values: ["Illimitées", "Illimitées", "Illimitées"] },
  { label: "Badge « Centre vérifié » (centre validé)", values: [true, true, true] },
  { label: "Messagerie avec les inscrits", values: [false, true, true] },
  { label: "Rappels J-7 et J-1 aux inscrits", values: [false, true, true] },
  { label: "Statistiques d'activité", values: [false, true, true] },
  { label: "Liste d'émargement PDF", values: [false, true, true] },
  { label: "Offres de formateur (30 jours glissants)", values: ["3", "10", "Illimitées"] },
  { label: "Mise en avant dans le catalogue", values: [false, false, true] },
  { label: "Recyclages ciblés (candidats dont la carte expire)", values: [false, false, true] },
];

const CANDIDATE_FEATURES = [
  "Profil complet et documents (CNAPS, SSIAP…)",
  "Toutes les offres, candidatures illimitées",
  "Messagerie avec les entreprises",
  "Signature électronique des contrats",
  "Réservation de formations",
];

export function PricingPage() {
  const [audience, setAudience] = useState("entreprises");
  const [billing, setBilling] = useState("monthly");
  const [switched, setSwitched] = useState(false);

  /* /tarifs#centres (liens du site et de l'app) ouvre directement les formules centres. */
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === "#centres") setAudience("centres");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const chooseAudience = (key) => {
    setSwitched(true);
    setAudience(key);
    const url = key === "centres" ? "#centres" : window.location.pathname + window.location.search;
    window.history.replaceState(null, "", url);
  };

  const plans = audience === "centres" ? CENTER_CARDS : COMPANY_PLANS;
  const freeMonths = Math.max(...plans.map((p) => p.freeMonths));

  return (
    <MotionConfig reducedMotion="user">
      <div className="mt-16 bg-background">
        {/* En-tête */}
        <section className="px-6 pt-16 pb-10 text-center md:pt-24">
          <Reveal fade={false} className="mx-auto max-w-3xl">
            <p className="text-eyebrow text-primary">Tarifs</p>
            <h1 className="mt-4 text-display text-foreground">Des formules simples, sans engagement.</h1>
            <p className="mx-auto mt-5 max-w-xl text-body-lg text-muted-foreground">
              Gratuit pour les candidats. Les entreprises et les centres de formation commencent gratuitement et
              évoluent quand ils le souhaitent.
            </p>
          </Reveal>
        </section>

        {/* Zone des formules : la bascule reste accrochée en haut tant qu'on la parcourt */}
        <div>
          {/* Ancre stable des liens /tarifs#centres */}
          <span id="centres" aria-hidden="true" className="block scroll-mt-24" />

          {/* Choix du public : contrôle flottant qui reste à portée pendant la lecture */}
          <div className="sticky top-[4.75rem] z-30 flex justify-center px-6">
            <SegmentedPill
              label="Formules pour"
              options={AUDIENCES}
              value={audience}
              onChange={chooseAudience}
              layoutId="audience"
              className="material-chrome border border-border/60 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.25)]"
              role="tablist"
            />
          </div>

          <div className="mx-auto max-w-6xl px-6 pt-10 pb-20 md:pb-28">
            <div className="flex flex-col items-center gap-2">
              <SegmentedPill
                label="Facturation"
                options={BILLING}
                value={billing}
                onChange={setBilling}
                layoutId="billing"
                size="sm"
                className="bg-muted"
              />
              <p className="text-[0.8125rem] text-muted-foreground">
                {billing === "yearly"
                  ? `Payé en une fois : ${freeMonths} mois offerts sur l'année.`
                  : `Résiliable à tout moment. ${freeMonths} mois offerts en annuel.`}{" "}
                Prix hors taxes, TVA 20 % en sus.
              </p>
            </div>

            {AUDIENCES.map((a) => (
              <div
                key={a.key}
                id={`panel-${a.key}`}
                role="tabpanel"
                aria-labelledby={`tab-${a.key}`}
                hidden={a.key !== audience}
              >
                {a.key === audience && (
                  <motion.div
                    initial={switched ? { opacity: 0, y: 12 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring.ui}
                  >
                    <PlanGrid plans={plans} billing={billing} />
                    {a.key === "entreprises" ? <CompanyExtras /> : <CenterExtras />}
                    <CompareTable
                      plans={plans}
                      rows={a.key === "centres" ? CENTER_ROWS : COMPANY_COMPARE}
                      title={
                        a.key === "centres" ? "Comparer les formules centres" : "Comparer les formules entreprises"
                      }
                    />
                  </motion.div>
                )}
              </div>
            ))}

            <p className="mt-8 text-center text-[0.8125rem] text-muted-foreground">
              Prix hors taxes (TVA 20 % en sus). Paiement sécurisé par Stripe. Conditions complètes dans nos{" "}
              <Link href="/conditions-generales-de-vente" className="text-foreground underline underline-offset-2">
                Conditions générales de vente
              </Link>
              .
            </p>
          </div>
        </div>

        <CandidatesSection />

        {/* FAQ */}
        <section aria-labelledby="faq-heading" className="px-6 py-20 md:py-28">
          <div className="mx-auto max-w-3xl">
            <Reveal className="text-center">
              <h2 id="faq-heading" className="text-title text-foreground">
                Questions fréquentes
              </h2>
            </Reveal>
            <div className="mt-10 space-y-10">
              {FAQ_GROUPS.map((g) => (
                <Reveal key={g.title}>
                  <h3 className="px-1 font-semibold text-[0.8125rem] text-muted-foreground">{g.title}</h3>
                  <div className="mt-2 rounded-[28px] border border-border/70 bg-card px-6 md:px-8">
                    <FaqAccordion items={g.items} />
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Appel final */}
        <section className="px-6 pb-24">
          <Reveal className="mx-auto max-w-3xl text-center">
            <h2 className="text-title text-foreground">Prêt à démarrer ?</h2>
            <p className="mx-auto mt-4 max-w-md text-muted-foreground leading-relaxed">
              Créez votre compte gratuitement. Aucune carte bancaire n'est demandée pour commencer.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Press className="flex">
                <Link
                  href="/auth/register"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-brand-secondary px-7 font-semibold text-primary-foreground tracking-[-0.01em] shadow-[0_8px_24px_-8px_var(--brand-glow)]"
                >
                  Créer un compte gratuit
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Press>
              <Press className="flex">
                <Link
                  href="/contact"
                  className="inline-flex h-12 w-full items-center justify-center rounded-full border border-border px-7 font-semibold text-foreground tracking-[-0.01em] transition-colors hover:bg-muted"
                >
                  Nous contacter
                </Link>
              </Press>
            </div>
          </Reveal>
        </section>
      </div>
    </MotionConfig>
  );
}

/* ─── Contrôle segmenté : la pastille glisse d'une option à l'autre (spring, interruptible) ─── */

function SegmentedPill({ label, options, value, onChange, layoutId, size = "md", className, role }) {
  const isTabs = role === "tablist";
  const groupProps = { role: isTabs ? "tablist" : "radiogroup", "aria-label": label };
  const itemProps = (key, active) =>
    isTabs
      ? { id: `tab-${key}`, role: "tab", "aria-selected": active, "aria-controls": `panel-${key}` }
      : { role: "radio", "aria-checked": active };

  return (
    <div {...groupProps} className={cn("flex rounded-full p-1", className)}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            {...itemProps(o.key, active)}
            onClick={() => onChange(o.key)}
            className={cn(
              "relative touch-manipulation rounded-full font-semibold tracking-[-0.005em] outline-none transition-[color,opacity] [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-70",
              size === "sm" ? "h-8 px-4 text-[0.8125rem]" : "h-10 px-5 text-[0.875rem]",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={spring.ui}
                className="absolute inset-0 rounded-full bg-background shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.06)] dark:bg-foreground/15"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── Cartes de formules ─── */

function PlanGrid({ plans, billing }) {
  return (
    <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
      {plans.map((plan, i) => (
        <Reveal key={plan.key} index={i} className="flex">
          <article
            className={cn(
              "relative flex w-full flex-col rounded-[28px] border bg-card p-7",
              plan.highlight
                ? "border-primary/60 shadow-[0_24px_60px_-24px_var(--brand-glow)] ring-1 ring-primary/40"
                : "border-border/70",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-headline text-foreground">{plan.name}</h3>
              {plan.badge && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-[0.75rem] text-primary">
                  {plan.badge}
                </span>
              )}
            </div>

            <Price plan={plan} billing={billing} />

            <Press className="mt-6 flex w-full">
              <Link
                href={plan.href}
                className={cn(
                  "inline-flex h-11 w-full items-center justify-center rounded-full font-semibold text-[0.9375rem] tracking-[-0.01em] transition-[filter,background-color]",
                  plan.highlight
                    ? "bg-linear-to-r from-primary to-brand-secondary text-primary-foreground shadow-[0_6px_20px_-6px_var(--brand-glow)] hover:brightness-110"
                    : "bg-foreground/[0.06] text-foreground hover:bg-foreground/10",
                )}
              >
                {plan.cta}
              </Link>
            </Press>

            <div className="mt-7 border-border/60 border-t pt-6">
              <p className="font-medium text-[0.8125rem] text-foreground">{plan.tagline}</p>
              <ul className="mt-3 space-y-2.5">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-[0.875rem] text-muted-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </Reveal>
      ))}
    </div>
  );
}

/** Prix : le chiffre change en fondu vertical, sans saut de mise en page. */
function Price({ plan, billing }) {
  const free = plan.monthly === 0;
  const yearly = billing === "yearly" && !free;
  const amount = yearly ? plan.yearly : plan.monthly;
  const note = free
    ? "Gratuit, sans limite de durée"
    : yearly
      ? `soit ${ttcOf(plan.yearly)} · ${euros(Math.round((plan.yearly / 12) * 100) / 100)} HT par mois`
      : `soit ${ttcOf(plan.monthly)} · ou ${euros(plan.yearly)} HT par an, ${plan.freeMonths} mois offerts`;

  return (
    <div className="mt-5">
      <div className="flex items-baseline gap-1.5">
        <span className="relative inline-flex overflow-hidden font-(family-name:--font-heading) font-bold text-[2.75rem] text-foreground leading-none tracking-[-0.03em] tabular-nums">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={amount}
              initial={{ y: "60%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-60%", opacity: 0 }}
              transition={spring.snappy}
            >
              {euros(amount)}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className="text-[0.875rem] text-muted-foreground">{free ? "" : yearly ? "HT/an" : "HT/mois"}</span>
      </div>
      <p className="mt-2 min-h-5 text-[0.8125rem] text-muted-foreground" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

/* ─── Compléments par public ─── */

function CompanyExtras() {
  return (
    <section aria-labelledby="addons-heading" className="mt-16">
      <h2 id="addons-heading" className="text-center text-headline text-foreground">
        Options, en complément de votre formule
      </h2>
      <ul className="mx-auto mt-6 max-w-3xl divide-y divide-border/60 overflow-hidden rounded-[24px] border border-border/70 bg-card">
        {ADD_ONS.map((addon) => (
          <li key={addon.name} className="flex gap-4 p-5 md:p-6">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <addon.icon className="size-5 text-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <h3 className="font-semibold text-foreground tracking-[-0.01em]">{addon.name}</h3>
                <p className="shrink-0 text-right tabular-nums">
                  <span className="font-semibold text-[0.9375rem] text-foreground">{addon.price}</span>
                  <span className="block text-[0.75rem] text-muted-foreground">soit {addon.priceTtc}</span>
                </p>
              </div>
              <p className="mt-1 text-[0.875rem] text-muted-foreground leading-relaxed">{addon.desc}</p>
              <p className="mt-2 text-[0.8125rem] text-muted-foreground">
                {addon.detail} · {addon.req}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CenterExtras() {
  return (
    <div className="mx-auto mt-16 flex max-w-3xl flex-col items-start gap-5 rounded-[24px] border border-border/70 bg-card p-6 md:flex-row md:items-center md:justify-between md:p-7">
      <div>
        <h2 className="font-semibold text-foreground tracking-[-0.01em]">Les réservations ne sont jamais limitées</h2>
        <p className="mt-1.5 text-[0.875rem] text-muted-foreground leading-relaxed">
          Les limites portent sur les sessions publiées en même temps. Vos stagiaires règlent la formation directement
          auprès de vous. Inscription{" "}
          <Link href="/auth/register?role=center" className="text-foreground underline underline-offset-2">
            sur le site
          </Link>{" "}
          ou dans l'app.{" "}
          <Link href="/formations" className="text-foreground underline underline-offset-2">
            Voir le catalogue
          </Link>
        </p>
      </div>
      <AppStoreBadges height={36} className="shrink-0" />
    </div>
  );
}

/* ─── Tableau comparatif ─── */

function CompareTable({ plans, rows, title }) {
  return (
    <section aria-labelledby="compare-heading" className="mt-20">
      <h2 id="compare-heading" className="text-center text-title text-foreground">
        {title}
      </h2>
      {/* relative : les textes sr-only du tableau restent dans le cadre défilant (sinon la page s'élargit sur mobile) */}
      <div className="relative mt-10 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left">
          <thead>
            <tr className="border-border border-b">
              <th scope="col" className="w-[40%] py-4 pr-4 font-normal">
                <span className="sr-only">Fonctionnalité</span>
              </th>
              {plans.map((p) => (
                <th
                  key={p.key}
                  scope="col"
                  className={cn(
                    "px-2 py-4 text-center font-semibold text-[0.9375rem] tracking-[-0.01em]",
                    p.highlight ? "text-primary" : "text-foreground",
                  )}
                >
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-border/60 border-b">
                <th scope="row" className="py-3.5 pr-4 font-normal text-[0.875rem] text-foreground">
                  {row.label}
                </th>
                {row.values.map((v, i) => (
                  <td key={plans[i].key} className="px-2 py-3.5 text-center text-[0.875rem] text-muted-foreground">
                    <CellValue value={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CellValue({ value }) {
  if (value === true) {
    return (
      <>
        <Check className="mx-auto size-4 text-primary" aria-hidden="true" />
        <span className="sr-only">Inclus</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus className="mx-auto size-4 text-muted-foreground/40" aria-hidden="true" />
        <span className="sr-only">Non inclus</span>
      </>
    );
  }
  return value;
}

/* ─── Candidats ─── */

function CandidatesSection() {
  return (
    <section
      aria-labelledby="candidates-heading"
      className="border-border/60 border-y bg-secondary/30 px-6 py-20 md:py-24"
    >
      <Reveal className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-2">
        <div>
          <p className="text-eyebrow text-primary">Candidats</p>
          <h2 id="candidates-heading" className="mt-4 text-title text-foreground">
            Gratuit. Pour toujours.
          </h2>
          <p className="mt-4 text-muted-foreground leading-relaxed">
            Agents et professionnels de la sécurité utilisent WeSafe sans jamais payer, sans carte bancaire et sans
            conditions. Tout se passe dans l'application.
          </p>
          <AppStoreBadges height={40} className="mt-7" />
        </div>
        <ul className="space-y-3 rounded-[28px] border border-border/70 bg-card p-7">
          {CANDIDATE_FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-3 text-[0.9375rem] text-foreground">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Check className="size-3 text-primary" aria-hidden="true" />
              </span>
              {f}
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
