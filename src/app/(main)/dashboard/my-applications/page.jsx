"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import {
  Award,
  Briefcase,
  CalendarClock,
  Car,
  CheckCircle,
  Dumbbell,
  ExternalLink,
  FileCheck,
  FileText,
  Globe,
  GraduationCap,
  IdCard,
  Lock,
  Mail,
  MapPin,
  MessagesSquare,
  Phone,
  Shield,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";

import {
  DetailSection,
  EmptyState,
  ListGroup,
  PageHeader,
  SearchField,
  Segmented,
  SelectableRow,
  SplitView,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { CATEGORY } from "@/constants/categories";
import { formatSalary } from "@/constants/salary";
import { HOBO_EMPLOYER_NOTE, hoboInfo, isHoboCertification } from "@/lib/candidate/hobo";
import { canGenerateContracts, canMessageCandidates } from "@/lib/company-plans";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";

import { MessagingSheet } from "../_components/chat/application-chat";
import { ContractSheet } from "./_components/contract-sheet";

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  applied: {
    title: "Candidature envoyée",
    description: "Un candidat a postulé à cette annonce.",
    badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-blue-500",
    isFinal: false,
  },
  selected: {
    title: "Profil sélectionné",
    description: "Vous avez sélectionné ce candidat pour la suite.",
    badgeClass: "bg-primary/10 text-primary",
    dotClass: "bg-violet-500",
    isFinal: false,
  },
  contract_sent: {
    title: "Contrat envoyé",
    description: "Vous avez envoyé un contrat au candidat.",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
    isFinal: false,
  },
  contract_signed_candidate: {
    title: "Contrat signé (candidat)",
    description: "Le candidat a signé le contrat.",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
    isFinal: false,
  },
  contract_signed_pro: {
    title: "Contrat finalisé",
    description: "Vous avez signé le contrat. La mission est confirmée.",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-600",
    isFinal: true,
  },
  confirmed: {
    title: "Mission confirmée",
    description: "Vous avez confirmé la mission au candidat.",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-600",
    isFinal: true,
  },
  rejected: {
    title: "Candidature refusée",
    description: "Vous avez refusé cette candidature.",
    badgeClass: "bg-red-500/10 text-red-700 dark:text-red-300",
    dotClass: "bg-red-500",
    isFinal: true,
  },
};

/** Étapes : avec contrat (Premium) ou mission confirmée sans contrat (Standard, Standard+). */
const STATUS_ORDER_CONTRACT = [
  "applied",
  "selected",
  "contract_sent",
  "contract_signed_candidate",
  "contract_signed_pro",
];
const STATUS_ORDER_CONFIRM = ["applied", "selected", "confirmed"];

/** Filtres : regroupent les étapes du contrat pour rester lisibles. */
const FILTERS = [
  { key: "all", label: "Toutes", statuses: null },
  { key: "applied", label: "À examiner", statuses: ["applied"] },
  { key: "selected", label: "Sélectionnés", statuses: ["selected"] },
  {
    key: "contract",
    label: "Missions",
    statuses: ["confirmed", "contract_sent", "contract_signed_candidate", "contract_signed_pro"],
  },
  { key: "rejected", label: "Refusées", statuses: ["rejected"] },
];

/** Libellés courts pour la liste et les pastilles. */
const SHORT_STATUS = {
  applied: "À examiner",
  selected: "Sélectionné",
  contract_sent: "Contrat envoyé",
  contract_signed_candidate: "Signé par le candidat",
  contract_signed_pro: "Contrat finalisé",
  confirmed: "Mission confirmée",
  rejected: "Refusée",
};
const STATUS_PILLS = Object.fromEntries(
  Object.entries(STATUS_CONFIG).map(([k, v]) => [k, { label: SHORT_STATUS[k] ?? v.title, className: v.badgeClass }]),
);

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getCatAcronym(id) {
  return CATEGORY.find((c) => c.id === id)?.acronym ?? id ?? "";
}

function _getCatLabel(id) {
  const cat = CATEGORY.find((c) => c.id === id);
  return cat ? `${cat.acronym} — ${cat.name}` : (id ?? "");
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDatetime(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return (
    d.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }) +
    " · " +
    d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
  );
}

function getInitials(firstname, lastname) {
  return `${(firstname ?? "").charAt(0)}${(lastname ?? "").charAt(0)}`.toUpperCase();
}

// ─── Timeline ────────────────────────────────────────────────────────────────

function buildTimelineSteps(events, withContract) {
  if (!events?.length) return [];
  const steps = [...events];
  const lastStatus = events[events.length - 1].status;
  const cfg = STATUS_CONFIG[lastStatus];
  if (cfg?.isFinal) return steps;
  // Un contrat déjà engagé garde son parcours, même si l'offre a changé depuis
  const order =
    withContract || STATUS_ORDER_CONTRACT.slice(2).includes(lastStatus) ? STATUS_ORDER_CONTRACT : STATUS_ORDER_CONFIRM;
  const idx = order.indexOf(lastStatus);
  const next = order[idx + 1];
  if (next) steps.push({ status: next, isPending: true });
  return steps;
}

function Timeline({ events, withContract }) {
  const steps = buildTimelineSteps(events, withContract);
  if (!steps.length) return <p className="text-muted-foreground text-sm">Aucun événement pour l'instant.</p>;

  return (
    <div className="flex flex-col">
      {steps.map((step, idx) => {
        const cfg = STATUS_CONFIG[step.status];
        if (!cfg) return null;
        const isPending = !!step.isPending;
        const isLast = idx === steps.length - 1;
        return (
          <div key={`${step.status}-${idx}`} className="flex gap-4">
            {/* dot + line */}
            <div className="flex flex-col items-center">
              <div className={`mt-1 size-2.5 shrink-0 rounded-full ${isPending ? "bg-border" : cfg.dotClass}`} />
              {!isLast && <div className="mt-1 mb-0 min-h-8 w-px flex-1 bg-border" />}
            </div>
            {/* content */}
            <div className={`flex-1 ${isLast ? "pb-0" : "pb-5"}`}>
              <p className={`font-medium text-sm ${isPending ? "text-muted-foreground" : ""}`}>{cfg.title}</p>
              <p className={`mt-0.5 text-xs ${isPending ? "text-muted-foreground/50" : "text-muted-foreground"}`}>
                {isPending ? "En attente…" : cfg.description}
              </p>
              {!isPending && step.created_at && (
                <div className="mt-1 flex items-center gap-1">
                  <CalendarClock className="size-3 text-muted-foreground/50" />
                  <span className="text-[11px] text-muted-foreground/50">{formatDatetime(step.created_at)}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Candidate Profile Sheet ──────────────────────────────────────────────────

const CNAPS_LABELS = {
  SURVEILLANCE_HUMAINE: "Surveillance Humaine",
  PROTECTION_RAPPROCHEE: "Protection Rapprochée",
  CYNOPHILE: "Cynophile",
  SURVEILLANCE_ELECTRONIQUE: "Surveillance Électronique",
  TRANSPORT_FONDS: "Transport de Fonds",
};
const DIPLOMA_LABELS = {
  TFP_APS: "TFP APS",
  TFP_APR: "TFP APR",
  BTS_MSE: "BTS Métiers de la Sécurité",
  CQP_APS: "CQP APS",
};
const CERT_LABELS = {
  SST: "Sauveteur Secouriste du Travail (SST)",
  PSC1: "PSC1",
  HABILITATION_ELECTRIQUE: "Habilitation Électrique",
  CACES: "CACES",
};

function DocStatusBadge({ status, expiresAt }) {
  const expired = expiresAt && new Date(expiresAt) < new Date();
  if (expired)
    return (
      <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-[10px] text-red-700 dark:bg-red-900/30 dark:text-red-400">
        Expiré
      </span>
    );
  if (status === "verified")
    return (
      <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-[10px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
        Vérifié
      </span>
    );
  if (status === "pending")
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-[10px] text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
        En attente
      </span>
    );
  if (status === "rejected")
    return (
      <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-[10px] text-red-700 dark:bg-red-900/30 dark:text-red-400">
        Rejeté
      </span>
    );
  return null;
}

function DocCard({ title, subtitle, expiresAt, status }) {
  const expired = expiresAt && new Date(expiresAt) < new Date();
  return (
    <div className="flex items-start justify-between gap-2 border-t py-2.5 first:border-0">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm">{title}</p>
        {subtitle && <p className="text-muted-foreground text-xs">{subtitle}</p>}
        {expiresAt && (
          <p className={`text-xs ${expired ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
            Exp. {new Date(expiresAt).toLocaleDateString("fr-FR")}
          </p>
        )}
      </div>
      <DocStatusBadge status={status} expiresAt={expiresAt} />
    </div>
  );
}

function ExperienceCard({ experience }) {
  const fmt = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : null);
  const period = [fmt(experience.start_date), fmt(experience.end_date)].filter(Boolean).join(" — ");
  return (
    <div className="border-t py-2.5 first:border-0">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold text-sm">{experience.title}</p>
        {experience.category && (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
            {experience.category}
          </span>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        {[experience.company, experience.location].filter(Boolean).join(" · ")}
      </p>
      {period && <p className="text-muted-foreground text-xs">{period}</p>}
      {experience.description && (
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{experience.description}</p>
      )}
    </div>
  );
}

function ProfileSectionHeader({ icon: Icon_, title, iconColor, iconBg }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <div
        className="flex size-8 shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: iconBg }}
      >
        <Icon_ className="size-4" style={{ color: iconColor }} />
      </div>
      <p className="font-bold text-sm">{title}</p>
    </div>
  );
}

function CandidateProfileSheet({ open, onClose, profile }) {
  const [cnapsCards, setCnapsCards] = useState([]);
  const [diplomas, setDiplomas] = useState([]);
  const [certifications, setCertifications] = useState([]);
  const [experiences, setExperiences] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional — fetch when sheet opens for this profile
  useEffect(() => {
    if (!open || !profile?.id) return;
    setLoadingDocs(true);
    Promise.all([
      supabase.from("user_cnaps_cards").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }),
      supabase.from("user_diplomas").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }),
      supabase
        .from("user_certifications")
        .select("*")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false }),
      supabase.from("experiences").select("*").eq("profile_id", profile.id).order("start_date", { ascending: false }),
    ]).then(([cnaps, dipl, certs, exp]) => {
      setCnapsCards(cnaps.data ?? []);
      setDiplomas(dipl.data ?? []);
      setCertifications(certs.data ?? []);
      setExperiences(exp.data ?? []);
      setLoadingDocs(false);
    });
  }, [open, profile?.id]);

  if (!profile) return null;

  const fullName = `${profile.firstname ?? ""} ${profile.lastname ?? ""}`.trim() || "Candidat";
  const calcAge = (b) => {
    if (!b) return null;
    const today = new Date(),
      born = new Date(b);
    let age = today.getFullYear() - born.getFullYear();
    if (
      today.getMonth() - born.getMonth() < 0 ||
      (today.getMonth() - born.getMonth() === 0 && today.getDate() < born.getDate())
    )
      age--;
    return age;
  };
  const age = calcAge(profile.birthday);
  const activeCnaps = cnapsCards.filter((c) => !c.expires_at || new Date(c.expires_at) >= new Date());

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="flex w-full max-w-lg flex-col gap-0 p-0">
        <SheetHeader className="shrink-0 border-b px-6 py-4">
          <div className="flex items-center gap-3">
            <Avatar className="size-10 border">
              <AvatarImage src={profile.avatar_url} />
              <AvatarFallback>{getInitials(profile.firstname, profile.lastname)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-bold text-base">{fullName}</SheetTitle>
              {profile.category && <p className="text-muted-foreground text-xs">{profile.category}</p>}
            </div>
            {profile.profile_status === "verified" && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-[11px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                Vérifié ✓
              </span>
            )}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col gap-4 p-6">
            {/* ── Identity card ── */}
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-start gap-4">
                <Avatar className="size-16 rounded-xl border">
                  <AvatarImage src={profile.avatar_url} className="rounded-xl object-cover" />
                  <AvatarFallback className="rounded-xl text-lg">
                    {getInitials(profile.firstname, profile.lastname)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-base">{fullName}</p>
                  {profile.category && <p className="mb-2 text-muted-foreground text-xs">{profile.category}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {age !== null && (
                      <span className="flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                        <User className="size-3" />
                        {age} ans
                      </span>
                    )}
                    {profile.gender && (
                      <span className="flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                        <User className="size-3" />
                        {profile.gender === "male" ? "Homme" : profile.gender === "female" ? "Femme" : profile.gender}
                      </span>
                    )}
                    {(profile.height || profile.weight) && (
                      <span className="flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                        <Dumbbell className="size-3" />
                        {[profile.height && `${profile.height} cm`, profile.weight && `${profile.weight} kg`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                    {profile.former_soldier && (
                      <span className="flex items-center gap-1 rounded-lg bg-emerald-100 px-2 py-1 text-[11px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                        <Shield className="size-3" />
                        Ancien militaire
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(profile.languages || profile.driving_licenses) && (
                <>
                  <div className="my-3 h-px bg-border" />
                  <div className="flex flex-col gap-2">
                    {profile.languages && (
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
                          <Globe className="size-3.5 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground">Langues</p>
                          <p className="font-medium text-sm">{profile.languages}</p>
                        </div>
                      </div>
                    )}
                    {profile.driving_licenses && (
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
                          <Car className="size-3.5 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground">Permis de conduire</p>
                          <p className="font-medium text-sm">{profile.driving_licenses}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* ── Contact ── */}
            <div className="rounded-xl border bg-card p-4">
              <ProfileSectionHeader icon={Mail} title="Contact" iconColor="#ea580c" iconBg="#ffedd5" />
              <div className="flex flex-col gap-0">
                {profile.email && (
                  <a
                    href={`mailto:${profile.email}`}
                    className="flex items-center gap-3 border-t py-2.5 first:border-0 hover:text-primary"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
                      <Mail className="size-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] text-muted-foreground">Email</p>
                      <p className="truncate font-medium text-sm">{profile.email}</p>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </a>
                )}
                {profile.phone && (
                  <a
                    href={`tel:${profile.phone}`}
                    className="flex items-center gap-3 border-t py-2.5 first:border-0 hover:text-primary"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                      <Phone className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] text-muted-foreground">Téléphone</p>
                      <p className="font-medium text-sm">{profile.phone}</p>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </a>
                )}
                {profile.city && (
                  <div className="flex items-center gap-3 border-t py-2.5 first:border-0">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30">
                      <MapPin className="size-3.5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Ville</p>
                      <p className="font-medium text-sm">{profile.city}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── Expériences ── */}
            {!loadingDocs && experiences.length > 0 && (
              <div className="rounded-xl border bg-card p-4">
                <ProfileSectionHeader icon={Briefcase} title="Expériences" iconColor="#b45309" iconBg="#fef3c7" />
                {experiences.map((exp) => (
                  <ExperienceCard key={exp.id} experience={exp} />
                ))}
              </div>
            )}

            {/* ── Vérifications ── */}
            <div className="rounded-xl border bg-card p-4">
              <ProfileSectionHeader icon={ShieldCheck} title="Vérifications" iconColor="#2563eb" iconBg="#dbeafe" />
              <div className="flex items-center justify-between border-t py-2.5">
                <div className="flex items-center gap-2">
                  <IdCard className="size-4 text-muted-foreground" />
                  <span className="text-sm">Pièce d'identité</span>
                </div>
                <DocStatusBadge status={profile.id_verification_status} />
              </div>
              <div className="flex items-center justify-between border-t py-2.5">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="text-sm">Sécurité sociale</span>
                </div>
                <DocStatusBadge status={profile.social_security_verification_status} />
              </div>
            </div>

            {/* ── CNAPS ── */}
            {!loadingDocs && activeCnaps.length > 0 && (
              <div className="rounded-xl border bg-card p-4">
                <ProfileSectionHeader icon={Shield} title="Cartes CNAPS" iconColor="#7c3aed" iconBg="#ede9fe" />
                {activeCnaps.map((card) => (
                  <DocCard
                    key={card.id}
                    title={CNAPS_LABELS[card.type] ?? card.type}
                    subtitle={card.number ? `N° ${card.number}` : null}
                    expiresAt={card.expires_at}
                    status={card.status}
                  />
                ))}
              </div>
            )}

            {/* ── Diplômes ── */}
            {!loadingDocs && diplomas.length > 0 && (
              <div className="rounded-xl border bg-card p-4">
                <ProfileSectionHeader icon={GraduationCap} title="Diplômes" iconColor="#0891b2" iconBg="#cffafe" />
                {diplomas.map((d) => (
                  <DocCard
                    key={d.id}
                    title={DIPLOMA_LABELS[d.type] ?? d.type}
                    expiresAt={d.expires_at}
                    status={d.status}
                  />
                ))}
              </div>
            )}

            {/* ── Certifications ── */}
            {!loadingDocs && certifications.length > 0 && (
              <div className="rounded-xl border bg-card p-4">
                <ProfileSectionHeader icon={Award} title="Certifications" iconColor="#16a34a" iconBg="#dcfce7" />
                {certifications.map((c) => {
                  // H0B0 : formation, recyclage conseillé (jamais « Expiré »), habilitation par l'employeur
                  if (isHoboCertification(c.type)) {
                    const hobo = hoboInfo(c);
                    return (
                      <DocCard
                        key={c.id}
                        title={hobo.title}
                        subtitle={[hobo.training, hobo.recycle, HOBO_EMPLOYER_NOTE].filter(Boolean).join(" · ")}
                        status={c.status}
                      />
                    );
                  }
                  return (
                    <DocCard
                      key={c.id}
                      title={CERT_LABELS[c.type] ?? c.type}
                      expiresAt={c.expires_at}
                      status={c.status}
                    />
                  );
                })}
              </div>
            )}

            {loadingDocs && (
              <div className="flex justify-center py-4">
                <p className="text-muted-foreground text-sm">Chargement des documents…</p>
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Application detail panel ─────────────────────────────────────────────────

function ApplicationDetail({
  application,
  statusEvents,
  companyId,
  plan,
  onSelect,
  onReject,
  onConfirmMission,
  onGenerateContract,
  draftRefreshKey,
}) {
  const [messagingOpen, setMessagingOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [contractId, setContractId] = useState(null);

  const status = application.current_status;
  const job = application.jobs;
  const profile = application.profiles;
  const salary = job ? formatSalary(job) : null;
  const hasContract = ["contract_sent", "contract_signed_candidate", "contract_signed_pro"].includes(status);
  const withContract = canGenerateContracts(plan);

  const candidateName = `${profile?.firstname ?? ""} ${profile?.lastname ?? ""}`.trim();

  // biome-ignore lint/correctness/useExhaustiveDependencies: draftRefreshKey is an intentional refresh trigger
  useEffect(() => {
    if (status !== "selected" || !withContract) {
      setHasDraft(false);
      return;
    }
    supabase
      .from("contracts")
      .select("id")
      .eq("apply_id", application.id)
      .in("status", ["draft", "published"])
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setHasDraft(!!data));
  }, [application.id, status, withContract, draftRefreshKey]);

  useEffect(() => {
    if (!hasContract) {
      setContractId(null);
      return;
    }
    supabase
      .from("contracts")
      .select("id")
      .eq("apply_id", application.id)
      .eq("status", "published")
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setContractId(data?.id ?? null));
  }, [application.id, hasContract]);

  const jobMeta = job
    ? [
        getCatAcronym(job.category),
        job.contract_type?.toUpperCase(),
        job.city && `${job.city}${job.department_code ? ` (${job.department_code})` : ""}`,
        salary && salary !== "Non spécifié" && salary,
        job.work_time && (job.work_time === "fulltime" ? "Temps plein" : "Temps partiel"),
      ].filter(Boolean)
    : [];
  const canMessage = status !== "applied" && status !== "rejected";
  const messagingUnlocked = canMessageCandidates(plan);

  return (
    <article className="flex flex-col">
      {/* Candidat */}
      <header className="flex flex-col gap-4 px-6 pt-6 pb-5">
        <div className="flex items-start gap-4">
          <Avatar className="size-14 border border-border/60 text-lg">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback className="bg-primary/10 font-semibold text-primary">
              {getInitials(profile?.firstname, profile?.lastname)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <StatusPill map={STATUS_PILLS} status={status} />
            <h2 className="mt-1.5 font-semibold text-[1.375rem] leading-tight tracking-[-0.02em]">
              {candidateName || "Candidat"}
            </h2>
            <p className="text-muted-foreground text-sm">Candidature reçue le {formatDate(application.created_at)}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {status === "applied" && (
            <Button className="rounded-full" onClick={() => onSelect(application)}>
              <CheckCircle className="mr-1.5 size-4" aria-hidden="true" />
              Sélectionner
            </Button>
          )}
          {status === "selected" && !withContract && (
            <Button className="rounded-full" onClick={() => onConfirmMission(application)}>
              <CheckCircle className="mr-1.5 size-4" aria-hidden="true" />
              Confirmer la mission
            </Button>
          )}
          {status === "selected" && withContract && (
            <Button className="rounded-full" onClick={() => onGenerateContract(application)}>
              {hasDraft ? (
                <FileText className="mr-1.5 size-4" aria-hidden="true" />
              ) : (
                <FileCheck className="mr-1.5 size-4" aria-hidden="true" />
              )}
              {hasDraft ? "Modifier le brouillon de contrat" : "Générer le contrat"}
            </Button>
          )}
          {canMessage && messagingUnlocked && (
            <Button variant="outline" className="rounded-full" onClick={() => setMessagingOpen(true)}>
              <MessagesSquare className="mr-1.5 size-4" aria-hidden="true" />
              Messagerie
            </Button>
          )}
          {canMessage && !messagingUnlocked && (
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/dashboard/billing" title="La messagerie avec les candidats est incluse dès Standard+">
                <Lock className="mr-1.5 size-4" aria-hidden="true" />
                Messagerie avec Standard+
              </Link>
            </Button>
          )}
          <Button variant="outline" className="rounded-full" onClick={() => setProfileOpen(true)}>
            <User className="mr-1.5 size-4" aria-hidden="true" />
            Voir le profil
          </Button>
          {(status === "applied" || status === "selected") && (
            <Button
              variant="ghost"
              className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onReject(application)}
            >
              Refuser
            </Button>
          )}
        </div>
        {status === "rejected" && <p className="text-muted-foreground text-sm">Cette candidature a été refusée.</p>}
        {(status === "contract_signed_pro" || status === "confirmed") && (
          <p className="text-muted-foreground text-sm">La mission est confirmée. Aucune action requise.</p>
        )}
        {status === "selected" && !withContract && (
          <p className="text-muted-foreground text-sm">
            Mettez-vous d'accord avec le candidat, puis confirmez la mission. La génération de contrats est incluse dans{" "}
            <Link href="/dashboard/billing" className="text-primary hover:underline">
              Premium
            </Link>
            .
          </p>
        )}
      </header>

      {hasContract && (
        <DetailSection title="Contrat de mission">
          <Link
            href={contractId ? `/contracts/${contractId}` : "#"}
            target="_blank"
            rel="noopener noreferrer"
            className="-mx-2 flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-muted/60 active:bg-muted active:duration-0"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
              <FileText className="size-[1.125rem]" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-sm">Contrat de mission</span>
              <span className="block text-muted-foreground text-sm">
                {status === "contract_signed_pro" ? "Voir le contrat" : "Voir et finaliser le contrat"}
              </span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </DetailSection>
      )}

      {job && (
        <DetailSection title="Offre concernée">
          <div>
            <p className="font-medium">{job.title}</p>
            {jobMeta.length > 0 && <p className="mt-0.5 text-muted-foreground text-sm">{jobMeta.join(" · ")}</p>}
          </div>
        </DetailSection>
      )}

      <DetailSection title="Suivi de la candidature">
        <Timeline events={statusEvents} withContract={withContract} />
      </DetailSection>

      <MessagingSheet
        open={messagingOpen}
        onClose={() => setMessagingOpen(false)}
        application={application}
        companyId={companyId}
      />
      <CandidateProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} profile={profile} />
    </article>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MyApplicationsPage() {
  const [companyId, setCompanyId] = useState(null);
  const [company, setCompany] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState(null);
  const [statusEvents, setStatusEvents] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  // Confirmation dialogs
  const [selectTarget, setSelectTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [contractSheetApp, setContractSheetApp] = useState(null);
  const [draftRefreshKey, setDraftRefreshKey] = useState(0);

  // Init
  // biome-ignore lint/correctness/useExhaustiveDependencies: fetchApplications is defined after this effect
  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setCompanyId(user.id);
      supabase
        .from("companies")
        .select("name, subscription_status")
        .eq("id", user.id)
        .maybeSingle()
        .then(({ data }) => setCompany(data ?? null));
      await fetchApplications(user.id);
    }
    init();
  }, []);

  async function fetchApplications(cid) {
    setLoading(true);
    const { data } = await supabase
      .from("applications")
      .select("*, jobs(*), profiles(*)")
      .eq("company_id", cid)
      .order("created_at", { ascending: false });
    const apps = data ?? [];
    setApplications(apps);
    // Lien d'un email (/go/candidature/<id>) : candidature ouverte directement
    const wanted = new URLSearchParams(window.location.search).get("id");
    const target = (wanted && apps.find((a) => a.id === wanted)) || apps[0];
    if (target) {
      setSelectedApp(target);
      if (target.id === wanted) {
        setMobileOpen(true);
        window.history.replaceState(null, "", window.location.pathname);
        markSeen(target);
      }
      await loadStatusEvents(target.id);
    }
    setLoading(false);
  }

  async function loadStatusEvents(applyId) {
    const { data } = await supabase
      .from("application_status_events")
      .select("*")
      .eq("application_id", applyId)
      .order("created_at", { ascending: true });
    setStatusEvents(data ?? []);
  }

  /** Candidature consultée : plus de pastille « nouveau » (company_notification, comme dans l'app). */
  async function markSeen(app) {
    if (!app?.company_notification) return;
    setApplications((prev) => prev.map((a) => (a.id === app.id ? { ...a, company_notification: false } : a)));
    await supabase.from("applications").update({ company_notification: false }).eq("id", app.id);
  }

  async function handleSelectApp(app) {
    setSelectedApp(app);
    setMobileOpen(true);
    markSeen(app);
    await loadStatusEvents(app.id);
  }

  async function updateStatus(applyId, newStatus) {
    await supabase.from("application_status_events").insert({
      application_id: applyId,
      status: newStatus,
      updated_by: "company",
    });
    await supabase
      .from("applications")
      .update({
        current_status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", applyId);

    setApplications((prev) => prev.map((a) => (a.id === applyId ? { ...a, current_status: newStatus } : a)));
    if (selectedApp?.id === applyId) {
      setSelectedApp((prev) => ({
        ...prev,
        current_status: newStatus,
      }));
      await loadStatusEvents(applyId);
    }
  }

  async function confirmSelect() {
    if (!selectTarget) return;
    await updateStatus(selectTarget.id, "selected");
    const candidateId = selectTarget.profiles?.id;
    if (candidateId && companyId) {
      await supabase.from("notifications").insert({
        actor_id: companyId,
        recipient_id: candidateId,
        type: "application_selected",
        title: selectTarget.jobs?.title ?? "Candidature",
        entity_type: "application",
        entity_id: selectTarget.id,
        body: "Le recruteur souhaite poursuivre avec vous.",
        is_read: false,
      });
    }
    logActivity(companyId, "application_select", { applicationId: selectTarget.id });
    setSelectTarget(null);
  }

  async function confirmReject() {
    if (!rejectTarget) return;
    await updateStatus(rejectTarget.id, "rejected");
    const candidateId = rejectTarget.profiles?.id;
    if (candidateId && companyId) {
      await supabase.from("notifications").insert({
        actor_id: companyId,
        recipient_id: candidateId,
        type: "application_rejected",
        title: "Profil refusé",
        entity_type: "application",
        entity_id: rejectTarget.id,
        body: "Le recruteur a refusé votre candidature.",
        is_read: false,
      });
    }
    logActivity(companyId, "application_reject", { applicationId: rejectTarget.id });
    setRejectTarget(null);
  }

  /** Sans contrat (Standard, Standard+) : la mission est confirmée directement, comme dans l'app. */
  async function confirmMission() {
    const target = confirmTarget;
    if (!target) return;
    setConfirmTarget(null);
    await updateStatus(target.id, "confirmed");
    const candidate = target.profiles;
    if (candidate?.id && companyId) {
      await supabase.from("notifications").insert({
        actor_id: companyId,
        recipient_id: candidate.id,
        type: "mission_confirmed",
        title: target.jobs?.title ?? "Mission",
        entity_type: "application",
        entity_id: target.id,
        body: "Le recruteur a confirmé votre mission.",
        is_read: false,
      });
    }
    if (candidate?.email) {
      supabase.functions
        .invoke("send-recruitment-status-email", {
          body: {
            recipientEmail: candidate.email,
            recipientName: `${candidate.firstname ?? ""} ${candidate.lastname ?? ""}`.trim(),
            actorName: company?.name ?? "",
            status: "confirmed",
            jobTitle: target.jobs?.title ?? "",
            recipientType: "candidate",
            applicationId: target.id,
          },
        })
        .catch(() => {
          // L'email est un complément : la notification suffit si l'envoi échoue
        });
    }
    logActivity(companyId, "application_confirm", { applicationId: target.id });
  }

  function handleContractSaved(newStatus, appId) {
    setDraftRefreshKey((k) => k + 1);
    if (!appId) return;
    if (newStatus) {
      setApplications((prev) => prev.map((a) => (a.id === appId ? { ...a, current_status: newStatus } : a)));
      setSelectedApp((prev) => (prev?.id === appId ? { ...prev, current_status: newStatus } : prev));
      loadStatusEvents(appId);
    }
  }

  // Liste filtrée
  const statusesOf = (key) => FILTERS.find((f) => f.key === key)?.statuses;
  const matchesFilter = (app, key) => {
    const statuses = statusesOf(key);
    return !statuses || statuses.includes(app.current_status);
  };
  const query = search.trim().toLowerCase();
  const filtered = applications.filter((app) => {
    const name = `${app.profiles?.firstname ?? ""} ${app.profiles?.lastname ?? ""}`.toLowerCase();
    const matchSearch = !query || name.includes(query) || app.jobs?.title?.toLowerCase().includes(query);
    return matchesFilter(app, filter) && matchSearch;
  });
  const toReview = applications.filter((a) => a.current_status === "applied").length;

  return (
    <div className="flex flex-col gap-6 lg:h-[calc(100dvh-7rem)]">
      <PageHeader
        title="Candidatures"
        description={
          applications.length === 0
            ? "Les candidatures reçues sur vos offres apparaîtront ici."
            : toReview > 0
              ? `${toReview} candidature${toReview > 1 ? "s" : ""} à examiner sur ${applications.length} reçue${applications.length > 1 ? "s" : ""}.`
              : `${applications.length} candidature${applications.length > 1 ? "s" : ""} reçue${applications.length > 1 ? "s" : ""}, toutes traitées.`
        }
      />

      {loading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Aucune candidature pour l'instant"
          description="Publiez une offre : les candidatures reçues apparaîtront ici."
          action={
            <Button asChild className="rounded-full">
              <Link href="/dashboard/my-jobs">Voir mes offres</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Segmented
              label="Filtrer les candidatures"
              value={filter}
              onChange={setFilter}
              options={FILTERS.map((f) => ({
                key: f.key,
                label: f.label,
                count: applications.filter((a) => matchesFilter(a, f.key)).length,
              }))}
            />
            <SearchField value={search} onChange={setSearch} placeholder="Candidat ou offre" className="sm:w-72" />
          </div>

          <SplitView
            detailLabel="Détail de la candidature"
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            empty={
              <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
                Sélectionnez une candidature.
              </div>
            }
            detail={
              selectedApp && (
                <ApplicationDetail
                  application={selectedApp}
                  statusEvents={statusEvents}
                  companyId={companyId}
                  plan={company?.subscription_status}
                  onSelect={(app) => setSelectTarget(app)}
                  onReject={(app) => setRejectTarget(app)}
                  onConfirmMission={(app) => setConfirmTarget(app)}
                  onGenerateContract={(app) => setContractSheetApp(app)}
                  draftRefreshKey={draftRefreshKey}
                />
              )
            }
            list={
              filtered.length === 0 ? (
                <p className="py-10 text-center text-muted-foreground text-sm">Aucune candidature pour ce filtre.</p>
              ) : (
                <ListGroup>
                  {filtered.map((app) => {
                    const name = `${app.profiles?.firstname ?? ""} ${app.profiles?.lastname ?? ""}`.trim();
                    return (
                      <SelectableRow
                        key={app.id}
                        selected={selectedApp?.id === app.id}
                        onSelect={() => handleSelectApp(app)}
                        leading={
                          <Avatar className="mt-0.5 size-9 shrink-0">
                            <AvatarImage src={app.profiles?.avatar_url} />
                            <AvatarFallback className="bg-primary/10 font-semibold text-primary text-xs">
                              {getInitials(app.profiles?.firstname, app.profiles?.lastname)}
                            </AvatarFallback>
                          </Avatar>
                        }
                        title={name || "Candidat"}
                        trailing={
                          <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-muted-foreground text-xs">
                            {app.company_notification && (
                              <span className="size-2 rounded-full bg-primary">
                                <span className="sr-only">Nouveau</span>
                              </span>
                            )}
                            {formatDate(app.created_at)}
                          </span>
                        }
                        subtitle={app.jobs?.title ?? "—"}
                        badges={<StatusPill map={STATUS_PILLS} status={app.current_status} />}
                      />
                    );
                  })}
                </ListGroup>
              )
            }
          />
        </>
      )}

      {/* Dialog — sélectionner */}
      <AlertDialog open={!!selectTarget} onOpenChange={(v) => !v && setSelectTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la sélection</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir sélectionner ce candidat pour la suite du processus de recrutement ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmSelect}>Confirmer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — confirmer la mission (sans contrat) */}
      <AlertDialog open={!!confirmTarget} onOpenChange={(v) => !v && setConfirmTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la mission</AlertDialogTitle>
            <AlertDialogDescription>
              Le candidat sera prévenu que vous confirmez sa mission. Vérifiez que vous êtes d'accord sur les conditions
              avant de confirmer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmMission}>Confirmer la mission</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — refuser */}
      <AlertDialog open={!!rejectTarget} onOpenChange={(v) => !v && setRejectTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer le refus</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir refuser cette candidature ? Cette action est définitive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmReject}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Refuser
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ContractSheet
        open={!!contractSheetApp}
        onClose={() => setContractSheetApp(null)}
        application={contractSheetApp}
        companyId={companyId}
        onContractSaved={handleContractSaved}
      />
    </div>
  );
}
