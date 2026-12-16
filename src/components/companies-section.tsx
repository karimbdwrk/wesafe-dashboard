import Link from "next/link";

import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  BookUser,
  Briefcase,
  Check,
  ClipboardList,
  FileSignature,
  Home,
  MessageCircle,
  QrCode,
  Zap,
} from "lucide-react";

import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { MacbookFrame } from "@/components/macbook-frame";
import { Button } from "@/components/ui/button";

/* Formule requise indiquée quand la fonction n'est pas dans l'offre gratuite (voir lib/pricing-data). */
const features = [
  {
    icon: Zap,
    title: "Missions Last Minute",
    description: "Un poste à pourvoir ce soir ? Publiez une mission Last Minute, signalée comme urgente aux agents.",
    plan: "Crédits",
  },
  {
    icon: BadgeCheck,
    title: "Des agents vérifiés",
    description:
      "Cartes CNAPS, diplômes et certifications sont contrôlés par l'équipe WeSafe avant d'apparaître comme vérifiés.",
  },
  {
    icon: MessageCircle,
    title: "Candidatures et messagerie",
    description: "Sélectionnez, refusez et échangez avec les candidats, dans l'app ou depuis votre espace sur le site.",
    plan: "Standard+",
  },
  {
    icon: FileSignature,
    title: "Contrats générés et signés",
    description:
      "Le contrat se remplit avec l'offre et le profil du candidat, puis se signe des deux côtés, tampon compris.",
    plan: "Premium",
  },
  {
    icon: QrCode,
    title: "Scanner et répertoire",
    description:
      "Scannez le QR code d'un agent pour voir son profil vérifié, puis retrouvez-le dans votre répertoire de contacts.",
    plan: "Premium",
  },
  {
    icon: BarChart3,
    title: "Statistiques",
    description: "Suivez vos offres publiées et les candidatures reçues, période par période.",
  },
];

/* ─── Espace entreprise redessiné (décoratif) ─── */

const nav = [
  { Icon: Home, label: "Accueil" },
  { Icon: Briefcase, label: "Offres" },
  { Icon: ClipboardList, label: "Candidatures", active: true },
  { Icon: MessageCircle, label: "Messagerie", badge: 2 },
  { Icon: BookUser, label: "Mes contacts" },
  { Icon: BarChart3, label: "Statistiques" },
];

const applicants = [
  {
    initials: "YB",
    name: "Yanis Benali",
    job: "Agent SSIAP 1",
    status: "Sélectionné",
    tone: "bg-success/15 text-success",
    active: true,
  },
  {
    initials: "SM",
    name: "Sarah Martin",
    job: "Agent cynophile",
    status: "Nouveau",
    tone: "bg-primary/12 text-primary",
  },
  { initials: "LD", name: "Léo Dupont", job: "Agent SSIAP 1", status: "Nouveau", tone: "bg-primary/12 text-primary" },
  {
    initials: "AK",
    name: "Amine K.",
    job: "Rondier de nuit",
    status: "Refusé",
    tone: "bg-muted text-muted-foreground",
  },
];

function CompanyScreen() {
  return (
    <div className="flex h-full w-full bg-background text-left">
      {/* Barre latérale */}
      <div className="hidden w-[26%] flex-col gap-0.5 border-border/60 border-r bg-secondary/50 p-2 sm:flex">
        <div className="mb-2 flex items-center gap-1.5 px-1">
          <div className="h-4 w-4 rounded-md bg-linear-to-br from-primary to-brand-accent" />
          <div>
            <p className="font-semibold text-[7px] text-foreground">Aizen Sécurité</p>
            <p className="text-[5.5px] text-muted-foreground">Espace entreprise</p>
          </div>
        </div>
        {nav.map(({ Icon, label, active, badge }) => (
          <div
            key={label}
            className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[6.5px] ${
              active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/70"
            }`}
          >
            <Icon className="h-2.5 w-2.5" />
            <span className="flex-1">{label}</span>
            {badge && (
              <span className="rounded-full bg-primary px-1 font-semibold text-[5.5px] text-primary-foreground">
                {badge}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Liste + fiche */}
      <div className="flex flex-1 flex-col p-2.5">
        <p className="font-semibold text-[10px] text-foreground tracking-[-0.01em]">Candidatures</p>
        <div className="mt-1.5 flex gap-1">
          {["Toutes · 12", "Nouvelles · 5", "Sélectionnées · 2"].map((c, i) => (
            <span
              key={c}
              className={`rounded-full px-1.5 py-0.5 text-[5.5px] ${i === 0 ? "bg-card font-semibold text-foreground shadow-sm" : "text-muted-foreground"}`}
            >
              {c}
            </span>
          ))}
        </div>

        <div className="mt-2 grid flex-1 grid-cols-[1fr_1.1fr] gap-2">
          <div className="space-y-1">
            {applicants.map((a) => (
              <div
                key={a.name}
                className={`flex items-center gap-1.5 rounded-md border p-1.5 ${
                  a.active ? "border-primary/30 bg-primary/[0.06]" : "border-border/50 bg-card"
                }`}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-[5px] text-primary">
                  {a.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[6.5px] text-foreground">{a.name}</p>
                  <p className="truncate text-[5.5px] text-muted-foreground">{a.job}</p>
                </div>
                <span className={`shrink-0 rounded-full px-1 py-px text-[5px] ${a.tone}`}>{a.status}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col rounded-md border border-border/60 bg-card p-2">
            <div className="flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 font-semibold text-[7px] text-primary">
                YB
              </span>
              <div>
                <p className="font-semibold text-[7.5px] text-foreground">Yanis Benali</p>
                <p className="inline-flex items-center gap-0.5 text-[5.5px] text-primary">
                  <BadgeCheck className="h-2 w-2" />
                  Profil vérifié
                </p>
              </div>
            </div>
            <div className="mt-2 space-y-0.5">
              {["Carte CNAPS", "SSIAP 1", "SST"].map((d) => (
                <div key={d} className="flex items-center justify-between text-[6px]">
                  <span className="text-foreground/80">{d}</span>
                  <Check className="h-2 w-2 text-success" />
                </div>
              ))}
            </div>
            <div className="mt-auto flex gap-1 pt-2">
              <span className="flex h-4 flex-1 items-center justify-center rounded border border-border text-[5.5px] text-foreground">
                Message
              </span>
              <span className="flex h-4 flex-1 items-center justify-center rounded bg-linear-to-r from-primary to-brand-secondary font-semibold text-[5.5px] text-primary-foreground">
                Générer le contrat
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompaniesSection() {
  return (
    <section id="entreprises" className="relative scroll-mt-20 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-16 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
          <Reveal y={32} scale={0.96} className="relative order-2 lg:order-1">
            <div aria-hidden="true">
              <MacbookFrame tilt={false} className="mx-auto w-full max-w-xl">
                <CompanyScreen />
              </MacbookFrame>
              {/* Contrat signé : se pose sur l'écran, ancré au bouton « Générer le contrat » */}
              <div className="absolute right-2 -bottom-10 flex items-center gap-3 rounded-2xl border border-border/70 bg-card/90 p-3.5 pr-5 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)] backdrop-blur-xl sm:-right-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-success/15">
                  <FileSignature className="h-4 w-4 text-success" />
                </span>
                <div>
                  <p className="font-semibold text-[0.8125rem] text-foreground tracking-[-0.005em]">Contrat signé</p>
                  <p className="text-[0.6875rem] text-muted-foreground">Par Yanis et par Aizen Sécurité</p>
                </div>
              </div>
            </div>
          </Reveal>

          <div className="order-1 lg:order-2">
            <Reveal>
              <p className="text-eyebrow text-primary">Entreprises de sécurité</p>
              <h2 className="mt-4 text-title text-foreground">Recrutez des agents vérifiés, sans paperasse</h2>
              <p className="mt-4 max-w-xl text-body-lg text-muted-foreground">
                De l&apos;offre au contrat signé, tout se passe dans l&apos;app et dans votre espace sur wesafeapp.fr.
                Publication gratuite pour commencer.
              </p>
            </Reveal>

            <div className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {features.map((item, i) => (
                <Reveal key={item.title} index={i % 2} y={16} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    <item.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[1rem] text-foreground text-headline">
                      {item.title}
                      {item.plan && (
                        <span className="rounded-full bg-secondary px-2 py-px font-medium text-[0.6875rem] text-muted-foreground tracking-normal">
                          {item.plan}
                        </span>
                      )}
                    </h3>
                    <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{item.description}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal index={1} className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Press lift={2}>
                <Button
                  asChild
                  className="h-12 gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] hover:brightness-110"
                >
                  <Link href="/auth/register?role=pro">
                    Inscrire mon entreprise
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </Press>
              <Link
                href="/tarifs"
                className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm tracking-[-0.005em] hover:underline hover:underline-offset-4"
              >
                Voir les formules
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
