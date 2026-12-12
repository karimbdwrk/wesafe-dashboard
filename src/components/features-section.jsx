import { Check, Clock, FileText, MapPin, Search, Shield, Users, Zap } from "lucide-react";

import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { cn } from "@/lib/utils";

/* Grille bento sur 6 colonnes : les deux fonctions phares (last minute, contrats)
   prennent plus de place et montent un aperçu ; les autres restent compactes. */
const features = [
  {
    icon: Clock,
    title: "Offres Last Minute",
    description: "Besoin urgent d'un agent ? Publiez une offre last minute et recevez des candidatures en temps réel.",
    span: "lg:col-span-4",
    visual: LastMinuteVisual,
  },
  {
    icon: Shield,
    title: "Profils vérifiés",
    description: "Chaque agent est vérifié : diplômes, certifications CNAPS, expérience. Recrutez en toute confiance.",
    span: "lg:col-span-2",
  },
  {
    icon: Search,
    title: "Processus de recrutement",
    description:
      "Un parcours de recrutement structuré et transparent, du dépôt de candidature à l'embauche, entièrement digitalisé.",
    span: "lg:col-span-2",
  },
  {
    icon: FileText,
    title: "Génération de contrats",
    description:
      "Générez vos contrats de travail en quelques clics grâce à nos modèles pré-remplis et conformes à la législation.",
    span: "lg:col-span-4",
    visual: ContractVisual,
  },
  {
    icon: Zap,
    title: "Matching intelligent",
    description:
      "Notre algorithme vous propose les candidats les plus pertinents selon vos critères et votre localisation.",
    span: "lg:col-span-3",
  },
  {
    icon: Users,
    title: "Gestion d'équipe",
    description:
      "Planifiez vos équipes, gérez les plannings et suivez la disponibilité de vos agents depuis l'application.",
    span: "lg:col-span-3",
  },
];

export function FeaturesSection() {
  return (
    <section id="fonctionnalites" className="relative pt-12 pb-20 md:pt-16 md:pb-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-eyebrow text-primary">Fonctionnalités</p>
          <h2 className="mt-4 text-title text-foreground">
            Tout ce dont vous avez besoin pour recruter dans la sécurité
          </h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Une plateforme complète pensée pour les professionnels de la sécurité privée.
          </p>
        </Reveal>

        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {features.map((feature, i) => {
            const Visual = feature.visual;
            return (
              <Reveal key={feature.title} index={i % 2} className={cn("flex", feature.span, Visual && "sm:col-span-2")}>
                <Press lift={4} tap={false} className="flex w-full">
                  <article
                    className={cn(
                      "flex w-full flex-col overflow-hidden rounded-[28px] border border-border/70 bg-card shadow-sm transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_12px_40px_-16px_var(--brand-glow)]",
                      Visual && "md:flex-row",
                    )}
                  >
                    <div className={cn("p-8", Visual && "md:w-[46%] md:shrink-0 md:self-center")}>
                      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-brand-accent/10">
                        <feature.icon className="h-6 w-6 text-primary" aria-hidden="true" />
                      </div>
                      <h3 className="text-headline text-foreground">{feature.title}</h3>
                      <p className="mt-3 text-muted-foreground leading-relaxed">{feature.description}</p>
                    </div>
                    {Visual && (
                      <div className="relative flex flex-1 items-center justify-center bg-linear-to-br from-primary/[0.06] to-brand-accent/[0.04] p-6 md:p-8">
                        <Visual />
                      </div>
                    )}
                  </article>
                </Press>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ─── Aperçus : illustrations décoratives, masquées aux lecteurs d'écran ─── */

const urgentMissions = [
  { role: "Agent SSIAP 1", place: "La Défense", when: "Ce soir · 20h – 6h", fresh: "À l'instant" },
  { role: "Agent cynophile", place: "Roissy", when: "Demain · 7h – 19h", fresh: "Il y a 4 min" },
];

function LastMinuteVisual() {
  return (
    <div className="relative w-full max-w-sm" aria-hidden="true">
      <div className="relative space-y-3">
        {urgentMissions.map((m, i) => (
          <div
            key={m.role}
            className={cn(
              "rounded-2xl border border-border/70 bg-card p-4 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.18)]",
              /* La plus ancienne recule : plus petite, comme une pile de notifications */
              i > 0 && "mx-3 scale-[0.98] shadow-none",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-0.5 font-semibold text-[0.6875rem] text-amber-600 tracking-[0.01em] dark:text-amber-400">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                Mission urgente
              </span>
              <span className="text-[0.6875rem] text-muted-foreground">{m.fresh}</span>
            </div>
            <p className="mt-2.5 font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{m.role}</p>
            <div className="mt-1 flex items-center gap-3 text-[0.8125rem] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {m.place}
              </span>
              <span>{m.when}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const contractLines = [
  { id: "parties", width: "w-full" },
  { id: "poste", width: "w-11/12" },
  { id: "duree", width: "w-4/5" },
  { id: "remuneration", width: "w-full" },
  { id: "clauses", width: "w-2/3" },
];

function ContractVisual() {
  return (
    <div
      className="w-full max-w-xs rounded-2xl border border-border/70 bg-card p-5 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.18)]"
      aria-hidden="true"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-[0.8125rem] text-foreground tracking-[-0.005em]">Contrat de travail · CDD</p>
          <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">Agent de sécurité · Paris 8e</p>
        </div>
        <FileText className="h-4 w-4 shrink-0 text-primary" />
      </div>

      <div className="mt-4 space-y-2">
        {contractLines.map((line) => (
          <div key={line.id} className={cn("h-1.5 rounded-full bg-foreground/[0.07]", line.width)} />
        ))}
      </div>

      <div className="mt-5 flex items-end justify-between gap-3 border-border/70 border-t pt-4">
        <div>
          <p className="text-[0.625rem] text-muted-foreground uppercase tracking-[0.06em]">Signature</p>
          {/* Paraphe manuscrit stylisé : aucun nom, juste un tracé */}
          <svg viewBox="0 0 120 36" className="mt-1 h-8 w-28 text-foreground/75" fill="none" aria-hidden="true">
            <path
              d="M4 26c6-10 10-18 14-18s-2 20 3 20 8-16 12-16-1 14 4 14 6-10 10-10 1 9 5 9 9-12 15-12c4 0-3 10 1 10 5 0 9-6 14-6 4 0 6 3 10 3 6 0 11-4 18-6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M30 31c18-2 40-3 62-2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 font-semibold text-[0.6875rem] text-emerald-600 dark:text-emerald-400">
          <Check className="h-3 w-3" />
          Signé
        </span>
      </div>
    </div>
  );
}
