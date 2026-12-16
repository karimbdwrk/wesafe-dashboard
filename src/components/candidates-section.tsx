import Link from "next/link";

import {
  ArrowRight,
  BadgeCheck,
  Bell,
  BellRing,
  CalendarClock,
  FileSignature,
  GraduationCap,
  Home,
  MapPin,
  MessageCircle,
  QrCode,
  Search,
  Sprout,
  User,
  Zap,
} from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { IphoneFrame } from "@/components/iphone-frame";
import { Reveal } from "@/components/landing/motion/reveal";

const features = [
  {
    icon: Zap,
    title: "Missions Last Minute",
    description: "Repérez les missions urgentes près de chez vous, souvent pour le jour même, et postulez en un geste.",
  },
  {
    icon: QrCode,
    title: "Votre QR code personnel",
    description:
      "Présentez votre profil vérifié au recruteur en un scan, sur le terrain ou en entretien. Il se renouvelle toutes les 30 secondes.",
  },
  {
    icon: MessageCircle,
    title: "Suivi et messagerie",
    description: "Chaque candidature est suivie étape par étape, et vous échangez avec le recruteur depuis l'app.",
  },
  {
    icon: FileSignature,
    title: "Contrat signé sur votre téléphone",
    description: "Le contrat arrive dans l'app : relisez-le et signez-le électroniquement, sans rien imprimer.",
  },
  {
    icon: BellRing,
    title: "Rappels de recyclage",
    description:
      "Votre carte CNAPS, SSIAP ou SST arrive à échéance ? L'app vous prévient et propose des sessions près de chez vous.",
  },
  {
    icon: Sprout,
    title: "Vous débutez ?",
    description:
      "Dites-le à l'inscription : WeSafe vous oriente vers les formations pour obtenir votre première carte professionnelle.",
  },
];

/* ─── Écrans redessinés (décoratifs) ─── */

function TabBar({ active }: { active: number }) {
  const tabs = [
    { Icon: Home, label: "Accueil" },
    { Icon: Search, label: "Offres" },
    { Icon: GraduationCap, label: "Formations" },
    { Icon: User, label: "Profil" },
  ];
  return (
    <div className="mt-auto grid grid-cols-4 border-border/60 border-t bg-card/95 px-1 pt-1.5 pb-3">
      {tabs.map(({ Icon, label }, i) => (
        <div key={label} className="flex flex-col items-center gap-0.5">
          <Icon className={`h-3 w-3 ${i === active ? "text-primary" : "text-muted-foreground/60"}`} />
          <span className={`text-[6.5px] ${i === active ? "font-semibold text-primary" : "text-muted-foreground"}`}>
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

function HomeScreen() {
  return (
    <div className="flex h-full w-full flex-col bg-background text-left">
      <div className="flex-1 space-y-2 overflow-hidden px-3 pt-9">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[7px] text-muted-foreground">Bonjour</p>
            <p className="font-semibold text-[11px] text-foreground tracking-[-0.01em]">Yanis</p>
          </div>
          <div className="relative flex h-6 w-6 items-center justify-center rounded-full bg-secondary">
            <Bell className="h-3 w-3 text-foreground" />
            <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
          </div>
        </div>

        {/* Mission Last Minute */}
        <div className="rounded-xl bg-linear-to-br from-primary to-brand-secondary p-2.5 text-primary-foreground shadow-[0_6px_16px_-8px_var(--brand-glow)]">
          <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 font-semibold text-[6.5px]">
            <Zap className="h-2 w-2" />
            Last Minute
          </span>
          <p className="mt-1.5 font-semibold text-[10px]">Agent SSIAP 1</p>
          <p className="text-[7.5px] opacity-85">Ce soir · 20h – 6h · Paris 8e</p>
          <div className="mt-2 flex h-5 items-center justify-center rounded-md bg-white font-semibold text-[7.5px] text-primary">
            Postuler
          </div>
        </div>

        {/* Recyclage à prévoir */}
        <div className="flex gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-2">
          <CalendarClock className="mt-0.5 h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold text-[8px] text-foreground">Votre MAC SST expire dans 2 mois</p>
            <p className="text-[7px] text-muted-foreground">3 sessions près de chez vous</p>
          </div>
        </div>

        {/* Candidatures */}
        <p className="pt-0.5 font-semibold text-[8px] text-foreground">Mes candidatures</p>
        {[
          {
            job: "Agent cynophile",
            company: "Créteil",
            status: "Contrat à signer",
            tone: "bg-primary/12 text-primary",
          },
          { job: "Agent de sécurité", company: "Boulogne", status: "Sélectionné", tone: "bg-success/15 text-success" },
        ].map((a) => (
          <div
            key={a.job}
            className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card p-2"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-[8px] text-foreground">{a.job}</p>
              <p className="inline-flex items-center gap-0.5 text-[6.5px] text-muted-foreground">
                <MapPin className="h-2 w-2" />
                {a.company}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-1.5 py-0.5 font-medium text-[6.5px] ${a.tone}`}>{a.status}</span>
          </div>
        ))}
      </div>
      <TabBar active={0} />
    </div>
  );
}

/* QR décoratif : trois repères de position + motif pseudo-aléatoire stable */
const QR_SIZE = 21;
function qrCells() {
  const cells: [number, number][] = [];
  let seed = 7;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= QR_SIZE - 8 && y < 8) || (x < 8 && y >= QR_SIZE - 8);
  for (let y = 0; y < QR_SIZE; y++) {
    for (let x = 0; x < QR_SIZE; x++) {
      if (!inFinder(x, y) && rand() > 0.52) cells.push([x, y]);
    }
  }
  return cells;
}
const QR_CELLS = qrCells();

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={7} height={7} rx={1.6} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} rx={1.1} fill="white" />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.7} fill="currentColor" />
    </g>
  );
}

function QrScreen() {
  return (
    <div className="flex h-full w-full flex-col bg-background text-left">
      <div className="flex flex-1 flex-col items-center px-4 pt-10 text-center">
        <p className="font-semibold text-[11px] text-foreground tracking-[-0.01em]">Mon QR code</p>
        <p className="mt-0.5 text-[7px] text-muted-foreground">Présentez-le au recruteur</p>

        <div className="mt-4 rounded-2xl bg-white p-3 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.35)]">
          <svg viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`} className="h-[118px] w-[118px] text-zinc-900" aria-hidden="true">
            {QR_CELLS.map(([x, y]) => (
              <rect
                key={`${x}-${y}`}
                x={x + 0.08}
                y={y + 0.08}
                width={0.84}
                height={0.84}
                rx={0.25}
                fill="currentColor"
              />
            ))}
            <Finder x={0} y={0} />
            <Finder x={QR_SIZE - 7} y={0} />
            <Finder x={0} y={QR_SIZE - 7} />
          </svg>
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[7px] text-muted-foreground">
          <svg viewBox="0 0 16 16" className="h-3 w-3 -rotate-90" aria-hidden="true">
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
            <circle
              cx="8"
              cy="8"
              r="6"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              strokeDasharray="37.7"
              strokeDashoffset="12"
              strokeLinecap="round"
            />
          </svg>
          Nouveau code dans 21 s
        </div>

        <div className="mt-4 w-full rounded-xl border border-border/60 bg-card p-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 font-semibold text-[8px] text-primary">
              YB
            </div>
            <div className="text-left">
              <p className="font-semibold text-[8.5px] text-foreground">Yanis Benali</p>
              <p className="inline-flex items-center gap-0.5 text-[6.5px] text-primary">
                <BadgeCheck className="h-2.5 w-2.5" />
                Profil vérifié · SSIAP 1 · SST
              </p>
            </div>
          </div>
        </div>
      </div>
      <TabBar active={3} />
    </div>
  );
}

export function CandidatesSection() {
  return (
    <section id="candidats" className="relative scroll-mt-20 border-border/60 border-y bg-secondary/30 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-16 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div>
            <Reveal>
              <p className="text-eyebrow text-primary">Agents et candidats</p>
              <h2 className="mt-4 text-title text-foreground">Votre prochain poste, dans votre poche</h2>
              <p className="mt-4 max-w-xl text-body-lg text-muted-foreground">
                Créez votre profil, faites vérifier vos cartes et diplômes une fois pour toutes, puis postulez partout
                en France. Gratuit, pour toujours.
              </p>
            </Reveal>

            <div className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {features.map((item, i) => (
                <Reveal key={item.title} index={i % 2} y={16} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    <item.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-[1rem] text-foreground text-headline">{item.title}</h3>
                    <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{item.description}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal index={1} className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
              <AppStoreBadges height={44} />
              <Link
                href="/jobs"
                className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm tracking-[-0.005em] hover:underline hover:underline-offset-4"
              >
                Voir les offres
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>

          {/* Deux écrans : l'accueil devant, le QR code derrière */}
          <Reveal index={1} y={32} scale={0.96} className="flex justify-center">
            <div className="relative h-[540px] w-[330px] sm:w-[380px]" aria-hidden="true">
              <div className="absolute top-0 right-0 rotate-[4deg] opacity-95">
                <IphoneFrame>
                  <QrScreen />
                </IphoneFrame>
              </div>
              <div className="absolute top-8 left-0 -rotate-[3deg]">
                <IphoneFrame>
                  <HomeScreen />
                </IphoneFrame>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
