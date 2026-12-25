"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useParams } from "next/navigation";

import {
  Award,
  BadgeCheck,
  Briefcase,
  Car,
  FileText,
  Globe,
  GraduationCap,
  IdCard,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Search,
  ShieldCheck,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";

import { getCategoryLabel } from "@/constants/categories";
import { CERTIFICATIONS } from "@/constants/certifications";
import { CNAPS_CARDS } from "@/constants/cnapscards";
import { DIPLOMAS } from "@/constants/diplomas";
import { HOBO_EMPLOYER_NOTE, hoboInfo, isHoboCertification } from "@/lib/candidate/hobo";
import { getJobDocumentChecklist, requiredDocCodes } from "@/lib/candidate/job-documents";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/**
 * Profil d'un candidat partagé depuis l'app (miroir de wesafe-app/app/profile.jsx).
 * Version complète pour les comptes autorisés par la RLS (entreprise ayant
 * reçu sa candidature, centre où il a réservé, admin). Sinon, si le candidat a
 * rendu son profil public (Paramètres de l'app), version publique sans
 * coordonnées via la RPC public_candidate_profile. Sinon on propose de se
 * connecter. Page non indexée (layout).
 */

const SPRING = { type: "spring", bounce: 0, duration: 0.45 };

// Libellés de l'app, puis référentiels du site, puis valeur brute
const APP_LABELS = {
  cnaps: {
    SURVEILLANCE_HUMAINE: "Surveillance humaine",
    PROTECTION_RAPPROCHEE: "Protection rapprochée",
    CYNOPHILE: "Cynophile",
    SURVEILLANCE_ELECTRONIQUE: "Surveillance électronique",
    TRANSPORT_FONDS: "Transport de fonds",
  },
  diploma: {
    TFP_APS: "TFP APS",
    TFP_APR: "TFP APR",
    BTS_MSE: "BTS Métiers de la sécurité",
    CQP_APS: "CQP APS",
  },
  cert: {
    SST: "Sauveteur secouriste du travail (SST)",
    PSC1: "PSC1",
    HABILITATION_ELECTRIQUE: "Habilitation électrique",
    CACES: "CACES",
  },
};
const REFERENCES = { cnaps: CNAPS_CARDS, diploma: DIPLOMAS, cert: CERTIFICATIONS };

function docLabel(kind, doc) {
  const type = doc.type ?? doc.name;
  if (!type) return { cnaps: "Carte professionnelle", diploma: "Diplôme", cert: "Certification" }[kind];
  if (APP_LABELS[kind][type]) return APP_LABELS[kind][type];
  const ref = REFERENCES[kind][String(type).toLowerCase()];
  return ref ? `${ref.acronym} — ${ref.name}` : type;
}

const STATUS = {
  verified: { label: "Vérifié", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  approved: { label: "Vérifié", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  pending: { label: "En vérification", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  rejected: { label: "Refusé", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
  expired: { label: "Expiré", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
  undated: { label: "Date manquante", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  declared: { label: "Déclaré", className: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  missing: { label: "Non fourni", className: "bg-muted text-muted-foreground" },
};

const isExpired = (d) => (d ? new Date(d) < new Date() : false);

const formatDate = (d, month = "long") =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month, year: "numeric" }) : null;
const formatMonth = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : null);

function age(birthday) {
  if (!birthday) return null;
  const b = new Date(birthday);
  const t = new Date();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a;
}

/** Champ liste stocké en tableau, en JSON ou en texte séparé par des virgules. */
function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter(Boolean);
  } catch {
    // texte libre
  }
  return String(value)
    .split(/[,;]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Numéro français affiché « 06 12 34 56 78 » et lien international « 33612345678 ». */
function phoneParts(phone) {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("330") && digits.length === 12) digits = digits.slice(3);
  else if (digits.startsWith("33") && digits.length === 11) digits = digits.slice(2);
  if (digits.length === 9) digits = `0${digits}`;
  const local = digits.length === 10 ? digits : null;
  return {
    display: local ? local.replace(/(\d{2})(?=\d)/g, "$1 ") : phone,
    tel: local ? `+33${local.slice(1)}` : phone.replace(/[^\d+]/g, ""),
    wa: local ? `33${local.slice(1)}` : phone.replace(/\D/g, ""),
  };
}

// ─── Briques ──────────────────────────────────────────────────────────────────

function Avatar({ url, name }) {
  const [failed, setFailed] = useState(false);
  const letters =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "?";
  return url && !failed ? (
    // biome-ignore lint/performance/noImgElement: avatar Supabase Storage
    <img
      src={url}
      alt=""
      onError={() => setFailed(true)}
      className="size-28 rounded-full object-cover shadow-lg ring-4 ring-background"
    />
  ) : (
    <span className="flex size-28 items-center justify-center rounded-full bg-gradient-to-b from-primary/70 to-primary font-semibold text-4xl text-primary-foreground shadow-lg ring-4 ring-background">
      {letters}
    </span>
  );
}

function Tag({ children, tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium text-[0.8125rem]",
        tone === "success"
          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : tone === "primary"
            ? "bg-primary/10 text-primary"
            : "bg-muted text-foreground/80",
      )}
    >
      {children}
    </span>
  );
}

function QuickAction({ icon: Icon, label, href, external }) {
  const cls =
    "flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 font-medium text-[0.75rem] shadow-xs ring-1 ring-border/60 outline-none transition-[transform,background-color] duration-150 focus-visible:ring-2 focus-visible:ring-ring/60";
  if (!href) {
    return (
      <span className={cn(cls, "text-muted-foreground/60")} aria-disabled="true">
        <Icon className="size-5" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <a
      href={href}
      {...(external && { target: "_blank", rel: "noopener noreferrer" })}
      className={cn(cls, "text-primary hover:bg-muted/50 active:scale-[0.96] active:bg-muted")}
    >
      <Icon className="size-5" aria-hidden="true" />
      {label}
    </a>
  );
}

function Group({ title, children, footer }) {
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="px-4 font-medium text-muted-foreground text-xs uppercase tracking-[0.06em]">{title}</h2>}
      <ul className="overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-border/60 [&>li+li]:border-border/60 [&>li+li]:border-t">
        {children}
      </ul>
      {footer && <p className="px-4 text-muted-foreground text-xs">{footer}</p>}
    </section>
  );
}

const ICON_TONES = {
  primary: "bg-primary/10 text-primary",
  info: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
};

function Row({ icon: Icon, tone = "primary", label, value, valueTone, trailing, href, multiline }) {
  const body = (
    <>
      <span
        className={cn("flex size-9 shrink-0 items-center justify-center rounded-[0.625rem]", ICON_TONES[tone])}
        aria-hidden="true"
      >
        <Icon className="size-[1.125rem]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-[0.9375rem] leading-snug">{label}</span>
        {value && (
          <span
            className={cn(
              "mt-0.5 block text-sm",
              multiline ? "whitespace-pre-line" : "truncate",
              valueTone === "danger" ? "text-red-600 dark:text-red-400" : "text-muted-foreground",
            )}
          >
            {value}
          </span>
        )}
      </span>
      {trailing}
    </>
  );
  const cls = "flex items-center gap-3 px-4 py-3";
  return (
    <li>
      {href ? (
        <a href={href} className={cn(cls, "transition-colors hover:bg-muted/50 active:bg-muted")}>
          {body}
        </a>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

function StatusChip({ status, expired }) {
  const s = STATUS[expired ? "expired" : status || "missing"] ?? STATUS.missing;
  return <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 font-medium text-xs", s.className)}>{s.label}</span>;
}

const ITEM_ICONS = { cnaps: ShieldCheck, diploma: GraduationCap, certification: Award, license: Car };
const KIND_ICONS = { cnaps: ShieldCheck, diploma: GraduationCap, cert: Award };

function DocRow({ kind, doc, icon }) {
  // H0B0 : formation, recyclage seulement conseillé (jamais « Expiré »), habilitation par l'employeur
  if (kind === "cert" && isHoboCertification(doc.type)) {
    const hobo = hoboInfo(doc);
    return (
      <Row
        icon={icon}
        label={hobo.title}
        value={[[hobo.training, hobo.recycle].filter(Boolean).join(" · "), HOBO_EMPLOYER_NOTE]
          .filter(Boolean)
          .join("\n")}
        multiline
        trailing={<StatusChip status={doc.status} />}
      />
    );
  }
  const expired = isExpired(doc.expires_at);
  const details = [
    doc.number ? `N° ${doc.number}` : null,
    doc.expires_at ? `${expired ? "Expiré le" : "Expire le"} ${formatDate(doc.expires_at, "short")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Row
      icon={icon}
      label={docLabel(kind, doc)}
      value={details || null}
      valueTone={expired ? "danger" : null}
      trailing={<StatusChip status={doc.status} expired={expired} />}
    />
  );
}

function Screen({ icon: Icon, title, children }) {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-6 pt-24 pb-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-muted">
        <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
      </span>
      <h1 className="font-semibold text-xl tracking-[-0.01em]">{title}</h1>
      {children}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 pt-28 pb-16" aria-hidden="true">
      <span className="size-28 animate-pulse rounded-full bg-muted" />
      <span className="h-7 w-48 animate-pulse rounded-full bg-muted" />
      <span className="h-4 w-64 animate-pulse rounded-full bg-muted" />
      <div className="mt-4 grid w-full grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-16 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
      <span className="mt-4 h-40 w-full animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { id } = useParams();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      const [{ data: session }, profile, cnaps, diplomas, certs, experiences] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
        supabase.from("user_cnaps_cards").select("*").eq("user_id", id).order("created_at", { ascending: false }),
        supabase.from("user_diplomas").select("*").eq("user_id", id).order("created_at", { ascending: false }),
        supabase.from("user_certifications").select("*").eq("user_id", id).order("created_at", { ascending: false }),
        supabase.from("experiences").select("*").eq("profile_id", id).order("start_date", { ascending: false }),
      ]);
      if (cancelled) return;
      const p = profile.data;
      if (!p || p.profile_status === "deleted") {
        // Profil rendu public par le candidat : version sans coordonnées
        const { data: pub } = await supabase.rpc("public_candidate_profile", { p_id: id });
        if (cancelled) return;
        if (pub) {
          setState({
            status: "ready",
            isPublic: true,
            profile: pub,
            cnaps: pub.cnaps ?? [],
            diplomas: pub.diplomas ?? [],
            certs: pub.certs ?? [],
            experiences: pub.experiences ?? [],
          });
          return;
        }
        // Sans session, la RLS masque le profil : on propose de se connecter
        setState({ status: session?.session ? "notfound" : "signin" });
        return;
      }
      setState({
        status: "ready",
        profile: p,
        // Cartes expirées gardées : signalées « Expiré » (à renouveler)
        cnaps: cnaps.data ?? [],
        diplomas: diplomas.data ?? [],
        certs: certs.data ?? [],
        experiences: experiences.data ?? [],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.status === "loading") return <Skeleton />;

  if (state.status === "signin") {
    return (
      <Screen icon={Lock} title="Connectez-vous pour voir ce profil">
        <p className="max-w-sm text-muted-foreground text-sm leading-relaxed">
          Ce profil est privé : il est réservé aux entreprises et aux centres de formation avec lesquels le candidat est
          en relation sur WeSafe.
        </p>
        <Link
          href={`/auth/login?next=${encodeURIComponent(`/profile/${id}`)}`}
          className="mt-3 h-10 rounded-full bg-primary px-6 font-medium text-primary-foreground text-sm leading-10 shadow-xs transition-transform active:scale-[0.97]"
        >
          Se connecter
        </Link>
      </Screen>
    );
  }

  if (state.status === "notfound") {
    return (
      <Screen icon={Search} title="Profil indisponible">
        <p className="max-w-sm text-muted-foreground text-sm leading-relaxed">
          Ce profil n'existe plus, ou votre compte n'a pas accès à ce candidat.
        </p>
      </Screen>
    );
  }

  const { profile: p, cnaps, diplomas, certs, experiences, isPublic } = state;
  const name = [p.firstname, p.lastname].filter(Boolean).join(" ") || "Candidat";
  const years = isPublic ? p.age : age(p.birthday);
  const gender = p.gender === "male" ? "Homme" : p.gender === "female" ? "Femme" : null;
  const phone = phoneParts(p.phone);
  const place = [p.city, p.department_code ? `(${p.department_code})` : null].filter(Boolean).join(" ");
  const languages = toList(p.languages);
  const licenses = toList(p.driving_licenses);
  // Documents du candidat pour la liste par métier (états expired / undated distincts de « non fourni »)
  const docs = [
    ...cnaps.map((d) => ({ ...d, _category: "cnaps", _kind: "cnaps" })),
    ...diplomas.map((d) => ({ ...d, _category: "diploma", _kind: "diploma" })),
    ...certs.map((d) => ({ ...d, _category: "certification", _kind: "cert" })),
  ];
  const checklist = getJobDocumentChecklist(p.job_categories, docs, p.driving_licenses);
  const required = requiredDocCodes(p.job_categories);
  const otherDocs = docs.filter(
    (d) => d.status !== "rejected" && !required.has(`${d._category}:${String(d.type).toUpperCase()}`),
  );
  const physique = [p.height && `${p.height} cm`, p.weight && `${p.weight} kg`].filter(Boolean).join(" · ");

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-muted/40 px-4 pt-24 pb-16 sm:pt-28">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING}
          className="mx-auto flex max-w-2xl flex-col gap-8"
        >
          {/* En-tête */}
          <header className="flex flex-col items-center gap-3 text-center">
            <Avatar url={p.avatar_url} name={name} />
            <div className="flex flex-col items-center gap-1">
              <h1 className="flex items-center gap-2 font-semibold text-[2rem] leading-tight tracking-[-0.025em]">
                {name}
                {p.profile_status === "verified" && (
                  <BadgeCheck className="size-6 text-emerald-500" aria-label="Profil vérifié" />
                )}
              </h1>
              {p.category && <p className="text-muted-foreground">{getCategoryLabel(p.category)}</p>}
              {place && (
                <p className="flex items-center gap-1 text-muted-foreground text-sm">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {place}
                </p>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {years != null && <Tag>{years} ans</Tag>}
              {gender && <Tag>{gender}</Tag>}
              {physique && <Tag>{physique}</Tag>}
              {p.former_soldier === true && <Tag tone="success">Ancien militaire</Tag>}
              {p.is_beginner === true && <Tag tone="primary">Débutant</Tag>}
            </div>
          </header>

          {/* Actions rapides (pas de coordonnées sur la version publique) */}
          {!isPublic && (
            <nav aria-label="Contacter le candidat" className="grid grid-cols-4 gap-2">
              <QuickAction icon={Phone} label="Appeler" href={phone && `tel:${phone.tel}`} />
              <QuickAction icon={MessageSquare} label="SMS" href={phone && `sms:${phone.tel}`} />
              <QuickAction icon={MessageCircle} label="WhatsApp" href={phone && `https://wa.me/${phone.wa}`} external />
              <QuickAction icon={Mail} label="E-mail" href={p.email && `mailto:${p.email}`} />
            </nav>
          )}

          {(phone || p.email) && (
            <Group title="Coordonnées">
              {phone && <Row icon={Phone} label="Téléphone" value={phone.display} href={`tel:${phone.tel}`} />}
              {p.email && <Row icon={Mail} label="E-mail" value={p.email} href={`mailto:${p.email}`} />}
            </Group>
          )}

          {(languages.length > 0 || licenses.length > 0) && (
            <Group title="Informations">
              {languages.length > 0 && (
                <Row icon={Globe} tone="info" label="Langues" value={languages.join(", ")} multiline />
              )}
              {licenses.length > 0 && (
                <Row icon={Car} tone="info" label="Permis de conduire" value={licenses.join(", ")} multiline />
              )}
            </Group>
          )}

          <Group title="Vérifications" footer="Contrôlées par l'équipe WeSafe à partir des documents fournis.">
            <Row
              icon={IdCard}
              tone="info"
              label="Pièce d'identité"
              trailing={<StatusChip status={p.id_verification_status} />}
            />
            {!isPublic && (
              <Row
                icon={FileText}
                tone="info"
                label="Sécurité sociale"
                trailing={<StatusChip status={p.social_security_verification_status} />}
              />
            )}
          </Group>

          {/* Par métier : documents attendus et leur état (expiré ≠ non fourni), comme la fiche de l'app */}
          {checklist.map((job) => (
            <Group key={job.id} title={job.name ? `${job.label} · ${job.name}` : job.label}>
              {job.items.length === 0 ? (
                <Row icon={Briefcase} tone="info" label="Aucun document exigé" />
              ) : (
                job.items.map((item) => (
                  <Row
                    key={item.key}
                    icon={ITEM_ICONS[item.key.split(":")[0]] ?? Award}
                    tone="info"
                    label={item.label}
                    value={item.note}
                    valueTone={item.state === "expired" ? "danger" : null}
                    multiline
                    trailing={<StatusChip status={item.state === "ok" ? "verified" : item.state} />}
                  />
                ))
              )}
            </Group>
          ))}

          {otherDocs.length > 0 && (
            <Group title={checklist.length ? "Autres documents" : "Documents"}>
              {otherDocs.map((d) => (
                <DocRow key={`${d._kind}:${d.id}`} kind={d._kind} doc={d} icon={KIND_ICONS[d._kind]} />
              ))}
            </Group>
          )}

          {experiences.length > 0 && (
            <Group title="Expériences">
              {experiences.map((e) => (
                <Row
                  key={e.id}
                  icon={Briefcase}
                  tone="warning"
                  label={e.title || "Expérience"}
                  value={[
                    [e.company, e.location].filter(Boolean).join(" · "),
                    `${formatMonth(e.start_date) ?? "?"} → ${e.end_date ? formatMonth(e.end_date) : "en cours"}`,
                    e.description,
                  ]
                    .filter(Boolean)
                    .join("\n")}
                  multiline
                />
              ))}
            </Group>
          )}

          <p className="text-center text-muted-foreground text-xs">
            {isPublic ? "Profil public" : "Profil partagé"} via WeSafe · membre depuis{" "}
            {formatMonth(p.created_at) ?? "—"}
          </p>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
