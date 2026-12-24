"use client";

import { useEffect, useState } from "react";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";

import { ArrowLeft, Check, Download, Eye, EyeOff, FileText, Loader2, Lock, PenLine, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Pill } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { buildCddHtml, buildCdiHtml, buildVacationsHtml, DAY_FR as PDF_DAY_FR } from "@/lib/contract-pdf-templates";
import { withSignedUrls } from "@/lib/storage/signed-url";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { toneClass } from "@/lib/training/catalog";
import { cn } from "@/lib/utils";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatSiret(value) {
  if (!value) return value;
  const cleaned = value.toString().replace(/\s/g, "");
  const match = cleaned.match(/^(\d{0,3})(\d{0,3})(\d{0,3})(\d{0,5})$/);
  if (match) return [match[1], match[2], match[3], match[4]].filter(Boolean).join(" ");
  return value;
}

function fr(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("fr-FR");
  } catch {
    return "—";
  }
}

/** « lun. 4 janv. 2027 » pour une date AAAA-MM-JJ (lue en heure locale). */
function frDay(date) {
  if (!date) return "—";
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function fmt2(n) {
  if (n == null) return "—";
  return n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtH(n) {
  if (n == null) return "—";
  return Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function calcAmplitude(start, end) {
  try {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (!Number.isNaN(diff) && diff > 0)
      return `${Math.floor(diff / 60)}h${diff % 60 > 0 ? String(diff % 60).padStart(2, "0") : ""}`;
  } catch {
    /* invalid time format — fall through */
  }
  return "—";
}

// ─── Briques du document ──────────────────────────────────────────────────────

/** Article du contrat : numéro discret, titre, contenu. */
function Article({ id, number, title, children }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-24 border-border/60 border-t px-5 py-7 first:border-t-0 sm:px-8"
    >
      {number != null && (
        <p className="mb-1 font-medium text-muted-foreground text-xs tabular-nums tracking-[0.01em]">
          Article {number}
        </p>
      )}
      <h2 id={`${id}-title`} className="mb-4 font-semibold text-[1.0625rem] leading-snug tracking-[-0.01em]">
        {title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** Liste groupée « libellé — valeur », lignes vides ignorées. */
function Fields({ rows }) {
  const list = rows.filter((r) => r && r[1] != null && r[1] !== "" && r[1] !== "—");
  if (!list.length) return null;
  return (
    <dl className="divide-y divide-border/60 overflow-hidden rounded-xl bg-muted/50">
      {list.map(([label, value]) => (
        <div
          key={label}
          className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
        >
          <dt className="shrink-0 text-muted-foreground text-sm">{label}</dt>
          <dd className="font-medium text-sm sm:text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function LegalText({ children }) {
  return <p className="text-pretty text-[0.9375rem] text-foreground/80 leading-7">{children}</p>;
}

function Callout({ label, tone, children }) {
  return (
    <div
      className={cn(
        "rounded-xl px-4 py-3 text-sm leading-relaxed",
        tone === "warning" ? "bg-amber-500/10 text-amber-900 dark:text-amber-200" : "bg-muted/50",
      )}
    >
      {label && <p className="mb-1 font-medium text-muted-foreground text-xs">{label}</p>}
      {children}
    </div>
  );
}

function Figure({ label, value, highlight }) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 rounded-xl px-4 py-3 sm:flex-col sm:items-start sm:gap-1",
        highlight ? "bg-primary/10" : "bg-muted/50",
      )}
    >
      <span className="text-muted-foreground text-sm">{label}</span>
      <span
        className={cn(
          "font-semibold text-lg tabular-nums tracking-[-0.01em]",
          highlight && "text-primary dark:text-primary-foreground",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function Party({ label, name, rows }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-medium text-muted-foreground text-xs">{label}</p>
        <p className="font-semibold text-base tracking-[-0.005em]">{name}</p>
      </div>
      <Fields rows={rows} />
    </div>
  );
}

/** Bloc de signature : l'image n'existe que si la partie a signé (voir sigUrl). */
function SigBlock({ label, name, sub, signed, signedAt, sigUrl, stampUrl, mention }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="min-w-0">
        <p className="font-medium text-muted-foreground text-xs">{label}</p>
        <p className="truncate font-semibold text-sm">{name}</p>
        <p className="min-h-4 truncate text-muted-foreground text-xs">{sub}</p>
      </div>
      <div
        className={cn(
          "relative flex h-24 items-center justify-center overflow-hidden rounded-xl",
          signed ? "border border-border/60 bg-white" : "border border-border border-dashed bg-muted/30",
        )}
      >
        {stampUrl && (
          <Image
            src={stampUrl}
            alt="Tampon de l'entreprise"
            width={72}
            height={72}
            className="pointer-events-none absolute inset-0 m-auto size-[4.5rem] object-contain opacity-25"
          />
        )}
        {sigUrl ? (
          <Image
            src={sigUrl}
            alt="Signature"
            width={160}
            height={56}
            className="relative max-h-14 max-w-40 object-contain"
          />
        ) : signed ? (
          <span className="flex items-center gap-1.5 font-medium text-green-700 text-sm">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Signé électroniquement
          </span>
        ) : (
          <span className="text-muted-foreground text-sm">En attente de signature</span>
        )}
      </div>
      <p className={cn("text-xs", signed ? "text-green-700 dark:text-green-400" : "text-muted-foreground")}>
        {signed ? `Signé le ${fr(signedAt)}` : "Non signé"}
        {mention && signed ? ` · ${mention}` : ""}
      </p>
    </div>
  );
}

/** Étapes de signature : le salarié signe d'abord (dans l'app), puis l'entreprise. */
function SignatureSteps({ steps }) {
  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && (
            <span
              className={cn(
                "absolute top-7 bottom-0 left-[0.8125rem] w-px",
                s.signed ? "bg-green-500/50" : "bg-border",
              )}
              aria-hidden="true"
            />
          )}
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full font-medium text-xs",
              s.signed ? "bg-green-600 text-white" : "border border-border bg-background text-muted-foreground",
            )}
            aria-hidden="true"
          >
            {s.signed ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
          </span>
          <div className="min-w-0 pt-0.5">
            <p className="truncate font-medium text-sm leading-tight">{s.label}</p>
            <p className="mt-0.5 truncate text-muted-foreground text-xs">{s.name}</p>
            <p className={cn("text-xs", s.signed ? "text-green-700 dark:text-green-400" : "text-muted-foreground")}>
              {s.signed ? `Signé le ${fr(s.at)}` : "En attente"}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Sommaire qui suit la lecture. */
function Toc({ items }) {
  const ids = items.map((i) => i.id).join(",");
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const els = ids
      .split(",")
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-96px 0px -60% 0px" },
    );
    for (const el of els) observer.observe(el);
    return () => observer.disconnect();
  }, [ids]);

  return (
    <nav aria-label="Sommaire du contrat" className="flex min-h-0 flex-col">
      <p className="mb-2 px-2 font-medium text-muted-foreground text-xs">Sommaire</p>
      <ul className="-mr-2 min-h-0 overflow-y-auto pr-2">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active === item.id ? "location" : undefined}
              className={cn(
                "flex gap-2 rounded-lg px-2 py-1.5 text-[0.8125rem] leading-snug transition-colors duration-150 active:bg-muted active:duration-0",
                active === item.id
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="w-4 shrink-0 text-right tabular-nums opacity-60">{item.number ?? ""}</span>
              <span className="min-w-0">{item.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function IconTile({ icon: Icon, tone = "primary" }) {
  return (
    <span
      className={cn(
        "mx-auto mb-2 flex size-12 items-center justify-center rounded-2xl",
        tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}

function CenteredState({ icon, tone, title, children, action }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/30 px-4 pt-16">
      <div className="flex max-w-sm flex-col items-center gap-2 text-center">
        <IconTile icon={icon} tone={tone} />
        <h1 className="font-semibold text-xl tracking-[-0.01em]">{title}</h1>
        <p className="text-muted-foreground text-sm leading-relaxed">{children}</p>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

// ─── Auth helpers ─────────────────────────────────────────────────────────────

async function isSuperAdmin(uid) {
  const { data } = await supabase.from("admins").select("role").eq("id", uid).maybeSingle();
  return data?.role === "super_admin" || data?.role === "admin";
}

function isContractParty(uid, contractData) {
  return uid === contractData.company_id || uid === contractData.candidate_id;
}

/**
 * Charge le contrat pour un utilisateur connecté, jamais avant la connexion.
 * L'accès est d'abord vérifié sur les seuls identifiants des parties : le contrat
 * complet (identité, n° de sécurité sociale…) n'est demandé que pour une partie
 * ou un admin. La vraie barrière reste la RLS de `contracts`.
 */
async function loadContract(uuid, user) {
  const { data: parties, error } = await supabase
    .from("contracts")
    .select("id, company_id, candidate_id")
    .eq("id", uuid)
    .maybeSingle();
  if (error || !parties) return { status: "not_found" };
  if (!isContractParty(user.id, parties) && !(await isSuperAdmin(user.id))) return { status: "unauthorized" };

  const { data: contract } = await supabase
    .from("contracts")
    .select("*, companies(*), profiles(*)")
    .eq("id", uuid)
    .maybeSingle();
  if (!contract) return { status: "not_found" };
  logActivity(user.id, "contract_view", { contractId: contract.id });
  // Signatures et tampon : liens temporaires (buckets privés), fiches et instantanés
  const [companies, profiles, companySnapshot, candidateSnapshot] = await Promise.all([
    withSignedUrls(contract.companies, ["signature_url", "stamp_url"]),
    withSignedUrls(contract.profiles, ["signature_url"]),
    withSignedUrls(contract.company_snapshot, ["signature_url", "stamp_url"]),
    withSignedUrls(contract.candidate_snapshot, ["signature_url"]),
  ]);
  return {
    status: "authorized",
    contract: {
      ...contract,
      companies,
      profiles,
      company_snapshot: companySnapshot,
      candidate_snapshot: candidateSnapshot,
    },
  };
}

// ─── Login dialog ─────────────────────────────────────────────────────────────

function LoginDialog({ open, onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError || !authData.user) {
        setError("Identifiants invalides. Vérifiez votre email et mot de passe.");
        return;
      }
      const status = await onLogin(authData.user);
      if (status === "unauthorized") {
        await supabase.auth.signOut({ scope: "local" });
        setError("Ce contrat ne vous appartient pas. Connectez-vous avec le bon compte.");
      } else {
        logActivity(authData.user.id, "login", { context: "contract_view" });
      }
    } catch {
      setError("Une erreur est survenue. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open}>
      <DialogContent
        className="rounded-2xl sm:max-w-sm"
        showCloseButton={false}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <IconTile icon={Lock} />
          <DialogTitle className="text-center">Contrat confidentiel</DialogTitle>
          <DialogDescription className="text-center">
            Connectez-vous avec le compte de l&apos;entreprise ou du salarié concerné.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleLogin} className="flex flex-col gap-3 pt-1">
          <div className="flex flex-col gap-1.5">
            <label className="font-medium text-sm" htmlFor="login-email">
              Adresse email
            </label>
            <Input
              id="login-email"
              type="email"
              placeholder="vous@exemple.fr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="font-medium text-sm" htmlFor="login-password">
              Mot de passe
            </label>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="-translate-y-1/2 absolute top-1/2 right-1.5 flex size-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground active:bg-muted"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button type="submit" className="mt-1 w-full rounded-full" disabled={submitting}>
            {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
            Se connecter
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Signature dialog (salarié puis employeur) ─────────────────────────────────

/**
 * Signature par code à 6 chiffres envoyé par email (send-contract-otp / verify-contract-otp),
 * comme dans l'app (wesafe-app/app/contract.jsx) : le salarié signe en premier, puis l'employeur.
 * `role` : "candidat" ou "pro".
 */
function SignContractDialog({
  open,
  onOpenChange,
  role,
  contract,
  dc,
  dd,
  legalRepName,
  candidateName,
  candidateEmail,
  companyEmail,
  currentUser,
  onSigned,
}) {
  const isPro = role === "pro";
  const [step, setStep] = useState("confirm"); // "confirm" | "otp"
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function reset() {
    setStep("confirm");
    setOtp("");
    setError("");
  }

  async function handleSendOtp() {
    setError("");
    setSubmitting(true);
    try {
      const { error: fnError } = await supabase.functions.invoke("send-contract-otp", {
        body: isPro
          ? {
              candidate_email: currentUser.email,
              candidate_name: legalRepName && legalRepName !== "—" ? legalRepName : (dc?.name ?? "vous"),
              company_name: dc?.name ?? "votre entreprise",
              contract_id: contract.id,
              role: "pro",
              job_title: contract.job_title ?? "",
              candidate_display_name: candidateName,
            }
          : {
              candidate_email: currentUser.email,
              candidate_name: dd?.firstname || candidateName,
              company_name: dc?.name ?? "l'entreprise",
              contract_id: contract.id,
              role: "candidat",
              job_title: contract.job_title ?? "",
            },
      });
      if (fnError) throw fnError;
      setStep("otp");
    } catch {
      setError("Impossible d'envoyer le code. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    if (otp.length !== 6) return;
    setError("");
    setSubmitting(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("verify-contract-otp", {
        body: { contract_id: contract.id, otp },
      });
      if (fnError) throw fnError;
      if (!data?.success) {
        setError(data?.error ?? "Code invalide.");
        return;
      }
      const signedAt = new Date().toISOString();
      const { error: updateError } = await supabase
        .from("contracts")
        .update(
          isPro
            ? { isProSigned: true, signed_at_company: signedAt }
            : { isSigned: true, signed_at_candidate: signedAt },
        )
        .eq("id", contract.id);
      if (updateError) throw updateError;

      // Statut de la candidature, notification et email à l'autre partie (comme confirmSign dans l'app)
      const status = isPro ? "contract_signed_pro" : "contract_signed_candidate";
      const applicationId = contract.apply_id;
      if (applicationId) {
        await supabase.from("application_status_events").insert({
          application_id: applicationId,
          status,
          updated_by: isPro ? "company" : "candidate",
        });
        await supabase
          .from("applications")
          .update({
            current_status: status,
            updated_at: signedAt,
            ...(isPro ? { candidate_notification: true } : { company_notification: true }),
          })
          .eq("id", applicationId);

        const recipientId = isPro ? contract.candidate_id : contract.company_id;
        if (recipientId) {
          await supabase.from("notifications").insert({
            actor_id: currentUser.id,
            recipient_id: recipientId,
            type: status,
            title: isPro ? "Contrat signé et tamponné par l'entreprise" : "Contrat signé par le candidat",
            entity_type: "application",
            entity_id: applicationId,
            body: isPro ? "L'entreprise a signé et tamponné le contrat." : "Le candidat a signé le contrat.",
            is_read: false,
          });
        }

        const recipientEmail = isPro ? candidateEmail : companyEmail;
        if (recipientEmail) {
          const { error: emailError } = await supabase.functions.invoke("send-recruitment-status-email", {
            body: {
              recipientEmail,
              recipientName: isPro ? candidateName : (dc?.name ?? "l'entreprise"),
              actorName: isPro ? (dc?.name ?? "l'entreprise") : candidateName,
              status,
              jobTitle: contract.job_title ?? "",
              recipientType: isPro ? "candidate" : "company",
              applicationId,
            },
          });
          if (emailError) console.error("[send-recruitment-status-email] Erreur:", emailError);
        }
      }

      logActivity(currentUser.id, "contract_sign", { contractId: contract.id, role: isPro ? "pro" : "candidate" });
      toast.success(isPro ? "Contrat signé et tamponné" : "Contrat signé");
      onSigned(signedAt);
      onOpenChange(false);
      reset();
    } catch {
      setError("Erreur lors de la vérification. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (submitting) return;
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent className="rounded-2xl sm:max-w-sm">
        {step === "confirm" && (
          <>
            <DialogHeader>
              <IconTile icon={PenLine} />
              <DialogTitle className="text-center">Signer le contrat</DialogTitle>
              <DialogDescription className="text-center">
                Nous envoyons un code à 6 chiffres à <strong className="text-foreground">{currentUser?.email}</strong>{" "}
                {isPro
                  ? `pour confirmer la signature et le tampon de ${dc?.name ?? "votre entreprise"}.`
                  : "pour confirmer votre signature. Votre signature manuscrite sera apposée sur le contrat."}
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-center text-destructive text-sm">
                {error}
              </p>
            )}
            <Button onClick={handleSendOtp} className="w-full rounded-full" disabled={submitting}>
              {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
              Recevoir le code
            </Button>
          </>
        )}
        {step === "otp" && (
          <>
            <DialogHeader>
              <IconTile icon={ShieldCheck} />
              <DialogTitle className="text-center">Code de signature</DialogTitle>
              <DialogDescription className="text-center">
                Saisissez le code reçu à l&apos;adresse {currentUser?.email}.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleVerifyOtp} className="flex flex-col gap-3 pt-1">
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="Code à 6 chiffres"
                placeholder="000000"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                className="h-12 text-center font-mono text-xl tracking-[0.5em]"
                autoFocus
                required
              />
              {error && (
                <p role="alert" className="text-center text-destructive text-sm">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full rounded-full" disabled={submitting || otp.length !== 6}>
                {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
                Confirmer la signature
              </Button>
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={submitting}
                className="text-muted-foreground text-sm hover:text-foreground disabled:opacity-50"
              >
                Renvoyer le code
              </button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ContractPage() {
  const { uuid } = useParams();
  const [contract, setContract] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [authState, setAuthState] = useState("loading");
  const [currentUser, setCurrentUser] = useState(null);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  /**
   * Charge le contrat pour `user` et met la page dans l'état correspondant.
   * Depuis la connexion, un mauvais compte reste sur le formulaire (message d'erreur).
   */
  async function openFor(user, { fromLogin = false } = {}) {
    const result = await loadContract(uuid, user);
    if (result.status === "not_found") {
      setNotFound(true);
      setAuthState("authorized");
    } else if (result.status === "unauthorized") {
      if (!fromLogin) setAuthState("unauthorized");
    } else {
      setContract(result.contract);
      setCurrentUser({ id: user.id, email: user.email });
      setAuthState("authorized");
    }
    return result.status;
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: ne relancer que si l'identifiant change
  useEffect(() => {
    if (!uuid) return;
    (async () => {
      const { data: authData } = await supabase.auth.getUser();
      // Sans session, rien n'est lu : la page affiche la connexion
      if (!authData?.user) return setAuthState("unauthenticated");
      await openFor(authData.user);
    })();
  }, [uuid]);

  if (authState === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-muted/30" aria-busy="true">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Chargement du contrat" />
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return (
      <div className="min-h-dvh bg-muted/30 px-4 pt-24 pb-16 sm:px-6" aria-hidden="true">
        {/* Silhouette du document, sans aucune donnée du contrat */}
        <div className="mx-auto flex max-w-5xl flex-col gap-6 opacity-60">
          <div className="flex flex-col gap-3">
            <div className="h-4 w-48 rounded-full bg-muted" />
            <div className="h-8 w-80 max-w-full rounded-full bg-muted" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <div className="h-[32rem] rounded-2xl border border-border/60 bg-card lg:order-1" />
            <div className="h-48 rounded-2xl border border-border/60 bg-card lg:order-2" />
          </div>
        </div>
        <LoginDialog open onLogin={(user) => openFor(user, { fromLogin: true })} />
      </div>
    );
  }

  if (notFound) {
    return (
      <CenteredState
        icon={FileText}
        title="Contrat introuvable"
        action={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/">Retour à l&apos;accueil</Link>
          </Button>
        }
      >
        Ce contrat n&apos;existe pas ou a été supprimé.
      </CenteredState>
    );
  }

  if (authState === "unauthorized") {
    return (
      <CenteredState
        icon={Lock}
        tone="danger"
        title="Accès refusé"
        action={
          <Button
            variant="outline"
            className="rounded-full"
            onClick={async () => {
              await supabase.auth.signOut({ scope: "local" });
              setAuthState("unauthenticated");
            }}
          >
            Changer de compte
          </Button>
        }
      >
        Seuls l&apos;entreprise et le salarié concernés peuvent consulter ce contrat.
      </CenteredState>
    );
  }

  // ── Derived data ─────────────────────────────────────────────────────────────

  const dc = contract.company_snapshot || contract.companies;
  const dd = contract.candidate_snapshot || contract.profiles;
  const sched = contract.schedule || {};
  const ws = sched.week_schedule || {};
  const vacs = sched.vacations || [];
  const schedKnown = sched.schedule_known || false;
  const isCDD = contract.contract_type === "CDD";
  const isVacations = isCDD && vacs.length > 0;
  const wLocType = contract.work_location_type || "single";

  // Identité des parties
  const legalRepName =
    [dc?.legal_representative_firstname, dc?.legal_representative_lastname].filter(Boolean).join(" ") ||
    dc?.legal_representative ||
    "—";
  const legalRepRole = dc?.legal_representative_role || "Dirigeant";
  const compAddr =
    [dc?.street, [dc?.postcode, dc?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || dc?.address || "—";
  const candAddr =
    [dd?.street, [dd?.postcode, dd?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || dd?.address || "—";
  const candidateName = `${dd?.firstname || ""} ${dd?.lastname || ""}`.trim() || "—";
  const candidateBirthday = dd?.birthday || dd?.birth_date;
  const companyName = dc?.name || "—";

  // Rémunération
  const monthlyHours = contract.total_hours ? parseFloat(contract.total_hours) : 151.67;
  const hourlyRate = contract.hourly_rate ? parseFloat(contract.hourly_rate) : null;
  const monthlySalary = hourlyRate != null ? Math.round(monthlyHours * hourlyRate * 100) / 100 : null;

  // Vacations totals
  const vacTotals = (() => {
    let totalMin = 0;
    for (const v of vacs) {
      try {
        const [sh, sm] = v.start_time.split(":").map(Number);
        const [eh, em] = v.end_time.split(":").map(Number);
        const diff = eh * 60 + em - (sh * 60 + sm);
        if (!Number.isNaN(diff) && diff > 0) totalMin += diff;
      } catch {
        /* invalid time format — skip vacation */
      }
    }
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return { label: `${h}h${m > 0 ? String(m).padStart(2, "0") : ""}`, hours: h + m / 60 };
  })();

  // Contrat
  const collective = contract.collective_agreement || "CCN Sécurité privée — IDCC 1351";
  const ref = (contract.apply_id || contract.id || "").substring(0, 8).toUpperCase() || "—";

  // État des signatures
  const fullySigned = contract.isSigned && contract.isProSigned;
  const sigStatus = fullySigned
    ? { label: "Signé", tone: "success" }
    : contract.isSigned || contract.isProSigned
      ? { label: "Signature en cours", tone: "warning" }
      : { label: "En attente de signature", tone: "muted" };

  // Images de signature (fiches à jour, sinon instantané) : affichées seulement une
  // fois que la partie a signé, sur la page comme dans le PDF.
  const companySigUrl = contract.isProSigned ? contract.companies?.signature_url || dc?.signature_url : null;
  const companyStampUrl = contract.isProSigned ? contract.companies?.stamp_url || dc?.stamp_url : null;
  const candidateSigUrl = contract.isSigned ? contract.profiles?.signature_url || dd?.signature_url : null;

  // Rôle de la personne connectée
  const isCompany = currentUser?.id === contract.company_id;
  const isCandidate = currentUser?.id === contract.candidate_id;
  const canSign = isCompany && contract.isSigned && !contract.isProSigned;
  // Le salarié signe en premier, un contrat envoyé (pas un brouillon), avec sa signature manuscrite (app)
  const candidateCanSign = isCandidate && !contract.isSigned && contract.status !== "draft";
  const candidateHasSignature = !!contract.profiles?.signature_url;

  // Horaires
  const enabledDays = Object.entries(ws).filter(([, v]) => v?.enabled);

  // Majorations
  const bonuses = [
    contract.is_night && contract.night_bonus != null && ["Nuit", `+${fmtH(contract.night_bonus)} €/h`],
    contract.is_sunday && contract.sunday_bonus != null && ["Dimanche", `+${fmtH(contract.sunday_bonus)} €/h`],
    contract.is_holiday && contract.holiday_bonus != null && ["Jours fériés", `+${fmtH(contract.holiday_bonus)} €/h`],
  ].filter(Boolean);

  const contractLabel = isVacations
    ? "CDD Vacations"
    : isCDD
      ? "Contrat à durée déterminée"
      : "Contrat à durée indéterminée";

  // Téléchargement PDF — même template HTML que l'app (contract-pdf-templates.js),
  // rendu dans un nouvel onglet puis imprimé (l'utilisateur choisit "Enregistrer en PDF").
  function handleDownloadPdf() {
    const d = {
      dc,
      dd,
      contract,
      company: { signature_url: companySigUrl, stamp_url: companyStampUrl },
      candidate: { signature_url: candidateSigUrl },
      apply: { id: contract.apply_id || contract.id },
      ws,
      vacs,
      schedKnown,
      DAY_FR: PDF_DAY_FR,
      monthlyHours,
      hourlyRate,
      monthlySalary,
    };
    const html = isVacations ? buildVacationsHtml(d) : isCDD ? buildCddHtml(d) : buildCdiHtml(d);
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.onload = () => {
      setTimeout(() => win.print(), 250);
    };
  }

  // ── Articles (numérotés dans l'ordre d'affichage) ────────────────────────────

  const articleList = [
    {
      title: "Parties au contrat",
      content: (
        <div className="flex flex-col gap-6">
          <Party
            label="Employeur"
            name={companyName}
            rows={[
              ["Forme juridique", dc?.legal_form],
              ["SIRET", dc?.siret ? formatSiret(dc.siret) : null],
              ["Code NAF / APE", dc?.naf_code],
              ["Siège social", compAddr],
              ["Représentant légal", legalRepName],
              ["Qualité", legalRepRole],
            ]}
          />
          <Party
            label="Salarié"
            name={candidateName}
            rows={[
              ["Date de naissance", candidateBirthday ? fr(candidateBirthday) : null],
              ["Lieu de naissance", dd?.birth_place],
              ["Nationalité", dd?.nationality],
              ["N° de sécurité sociale", dd?.social_security_number],
              ["Adresse", candAddr],
            ]}
          />
        </div>
      ),
    },
    {
      title: "Engagement et nature du contrat",
      content: (
        <>
          <Fields
            rows={[
              [
                "Type de contrat",
                isVacations ? "CDD Vacations" : isCDD ? "Durée déterminée (CDD)" : "Durée indéterminée (CDI)",
              ],
              ["Intitulé du poste", contract.job_title],
              ["Classification", contract.category],
              ["Convention collective", collective],
              ["Code IDCC", "1351"],
              ["Prise d'effet", fr(contract.start_date)],
              isCDD && ["Fin du contrat", contract.end_date ? fr(contract.end_date) : null],
            ]}
          />
          {contract.cnaps_required && (
            <p className="flex items-center gap-2 text-sm">
              <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
              Carte professionnelle CNAPS requise pour ce poste
            </p>
          )}
          {contract.job_description && (
            <Callout label="Description de la mission">
              <span className="whitespace-pre-line">{contract.job_description}</span>
            </Callout>
          )}
          {isCDD && contract.contract_reason && (
            <Callout label="Motif de recours au CDD (art. L. 1242-2 C. trav.)">
              {contract.contract_reason}
              {contract.cdd_reason_code && (
                <span className="text-muted-foreground"> · code {contract.cdd_reason_code}</span>
              )}
            </Callout>
          )}
          {isCDD && (
            <LegalText>
              {isVacations
                ? "Le présent contrat est conclu sous la forme CDD Vacations pour l'accomplissement de missions ponctuelles. À l'issue, le salarié percevra une indemnité de fin de contrat égale à 10 % de la rémunération totale brute (art. L. 1243-8 C. trav.)."
                : "À l'issue du présent contrat, le salarié percevra une indemnité de fin de contrat égale à 10 % de la rémunération totale brute (art. L. 1243-8 C. trav.), sauf renouvellement ou embauche en CDI."}
            </LegalText>
          )}
        </>
      ),
    },
    contract.trial_period && {
      title: "Période d'essai",
      content: (
        <LegalText>
          Le présent contrat est soumis à une{" "}
          <strong className="font-semibold text-foreground">période d&apos;essai de {contract.trial_period}</strong>,
          renouvelable une fois par accord exprès des parties, dans la limite autorisée par la convention collective et
          l&apos;art. L.&nbsp;1221-19 du Code du travail.
        </LegalText>
      ),
    },
    {
      title: "Lieu de travail",
      content: (
        <>
          <Callout label={contract.work_location_name || undefined}>
            {wLocType === "multiple" && contract.work_location ? (
              <ul className="list-inside list-disc space-y-0.5">
                {(() => {
                  try {
                    const locs = JSON.parse(contract.work_location);
                    return (Array.isArray(locs) ? locs : []).map((l) => <li key={l}>{l}</li>);
                  } catch {
                    return <li>{contract.work_location}</li>;
                  }
                })()}
              </ul>
            ) : (
              contract.work_location || "—"
            )}
          </Callout>
          <LegalText>
            {wLocType === "multiple"
              ? "Le salarié est amené à intervenir sur les différents sites listés ci-dessus. Ce déplacement ne constitue pas une modification du contrat de travail."
              : wLocType === "zone"
                ? "Le salarié est susceptible d'exercer ses fonctions dans l'ensemble de la zone géographique définie ci-dessus."
                : "Le lieu de travail habituel est défini ci-dessus. Toute modification substantielle nécessiterait l'accord du salarié."}
          </LegalText>
        </>
      ),
    },
    {
      title: "Durée du travail et horaires",
      content: (
        <>
          {isVacations ? (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                <Figure label="Vacations" value={String(vacs.length)} />
                <Figure label="Volume total" value={vacTotals.label} />
                <Figure label="Première vacation" value={vacs.length > 0 ? fr(vacs[0].date) : "—"} />
              </div>
              <ul className="divide-y divide-border/60 overflow-hidden rounded-xl bg-muted/50">
                {vacs.map((v, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: no stable id
                    key={i}
                    className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm"
                  >
                    <span className="first-letter:uppercase">{frDay(v.date)}</span>
                    <span className="text-right tabular-nums">
                      {v.start_time} – {v.end_time}
                      <span className="ml-2 inline-block w-12 text-muted-foreground">
                        {calcAmplitude(v.start_time, v.end_time)}
                      </span>
                    </span>
                  </li>
                ))}
                <li className="flex items-baseline justify-between gap-4 px-4 py-2.5 font-semibold text-sm">
                  <span>Total</span>
                  <span className="tabular-nums">{vacTotals.label}</span>
                </li>
              </ul>
              <LegalText>
                L&apos;employeur se réserve le droit de modifier les horaires de chaque vacation avec un délai de
                prévenance raisonnable, dans le respect des dispositions légales.
              </LegalText>
            </>
          ) : schedKnown && enabledDays.length > 0 ? (
            <ul className="divide-y divide-border/60 overflow-hidden rounded-xl bg-muted/50">
              {enabledDays.map(([day, h]) => (
                <li key={day} className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
                  <span>{day}</span>
                  <span className="text-right tabular-nums">
                    {h.start || "—"} – {h.end || "—"}
                    <span className="ml-2 inline-block w-12 text-muted-foreground">
                      {calcAmplitude(h.start || "", h.end || "")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <LegalText>
              La durée mensuelle de travail est fixée à{" "}
              <strong className="font-semibold text-foreground">{fmtH(monthlyHours)} heures par mois</strong>. Les
              horaires précis seront communiqués par l&apos;employeur. Toute heure effectuée au-delà de la durée légale
              de 35 h par semaine constitue une heure supplémentaire ouvrant droit à majoration (art. L. 3121-28 C.
              trav.).
            </LegalText>
          )}
          {bonuses.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-medium text-muted-foreground text-xs">Majorations de salaire</p>
              <Fields rows={bonuses} />
            </div>
          )}
        </>
      ),
    },
    {
      title: "Rémunération",
      content: (
        <>
          {monthlySalary != null ? (
            <div className="grid gap-2 sm:grid-cols-3">
              <Figure label="Salaire brut mensuel" value={`${fmt2(monthlySalary)} €`} highlight />
              <Figure label="Taux horaire brut" value={`${fmt2(hourlyRate)} €/h`} />
              <Figure label="Heures par mois" value={`${fmtH(monthlyHours)} h`} />
            </div>
          ) : (
            <Fields
              rows={[
                ["Taux horaire brut", contract.hourly_rate ? `${contract.hourly_rate} €/h` : null],
                ["Volume horaire mensuel", `${fmtH(monthlyHours)} h par mois`],
              ]}
            />
          )}
          {contract.overtime_rate && <Fields rows={[["Heures supplémentaires", `${contract.overtime_rate} €/h`]]} />}
          <LegalText>
            La rémunération versée est au moins égale au SMIC en vigueur (art. L. 3231-2 C. trav.) ou au salaire minimum
            conventionnel si plus favorable. Le bulletin de paie est remis mensuellement (art. L. 3243-2 C. trav.).
          </LegalText>
        </>
      ),
    },
    (contract.meal_bonus || contract.transport_bonus) && {
      title: "Avantages et primes",
      content: (
        <Fields
          rows={[
            ["Prime de repas", contract.meal_bonus ? `${contract.meal_bonus} €` : null],
            ["Prime de transport", contract.transport_bonus ? `${contract.transport_bonus} €` : null],
          ]}
        />
      ),
    },
    {
      title: "Congés payés",
      content: (
        <LegalText>
          Le salarié bénéficie de 2,5 jours ouvrables de congés payés par mois de travail effectif, soit 30 jours
          ouvrables par année complète (art. L. 3141-3 C. trav.).{" "}
          {isCDD
            ? "À l'issue du contrat, une indemnité compensatrice de congés payés égale à 10 % de la rémunération totale brute sera versée (art. L. 3141-26 C. trav.)."
            : "Les dates de congés sont fixées par l'employeur après consultation du salarié, en respectant un délai de prévenance d'un mois."}
        </LegalText>
      ),
    },
    {
      title: "Mutuelle et prévoyance collective",
      content: (
        <LegalText>
          Le salarié bénéficie du régime collectif et obligatoire de frais de santé en vigueur dans l&apos;entreprise,
          conformément à la loi n° 2013-504 du 14 juin 2013. La cotisation patronale représente au minimum 50 % du
          montant de la cotisation totale. Un régime de prévoyance collective (incapacité, invalidité, décès) est
          également applicable selon les dispositions conventionnelles en vigueur.
        </LegalText>
      ),
    },
    {
      title: "Maladie, accident du travail et maintien de salaire",
      content: (
        <LegalText>
          En cas d&apos;absence pour maladie ou accident dûment justifié par un certificat médical transmis dans les 48
          heures, le salarié bénéficiera du maintien de tout ou partie de sa rémunération dans les conditions prévues
          par la convention collective et les art. L. 1226-1 et suivants du Code du travail.
        </LegalText>
      ),
    },
    {
      title: "Formation professionnelle et CPF",
      content: (
        <LegalText>
          Le salarié bénéficie du droit à la formation professionnelle continue conformément aux art. L. 6311-1 et
          suivants du Code du travail. Il dispose d&apos;un Compte Personnel de Formation (CPF) alimenté à raison de 500
          € par an (plafonné à 5 000 €) ou 800 € pour les salariés peu qualifiés (plafonné à 8 000 €).
        </LegalText>
      ),
    },
    {
      title: "Obligations du salarié – Loyauté, discrétion et confidentialité",
      content: (
        <LegalText>
          Le salarié s&apos;engage à observer une obligation de loyauté envers l&apos;employeur, à exécuter de bonne foi
          les tâches confiées et à respecter les règles internes de l&apos;entreprise. Il est tenu à une obligation de
          discrétion concernant toutes les informations confidentielles auxquelles il aurait accès dans le cadre de ses
          fonctions, pendant et après l&apos;exécution du contrat.
        </LegalText>
      ),
    },
    !isCDD && {
      title: "Rupture du contrat de travail",
      content: (
        <>
          <ul className="divide-y divide-border/60 overflow-hidden rounded-xl bg-muted/50">
            {[
              ["Démission", "Préavis selon la convention collective", "Art. L. 1237-1"],
              ["Licenciement", "Préavis selon l'ancienneté et la convention", "Art. L. 1234-1"],
              ["Rupture conventionnelle", "15 jours de rétractation", "Art. L. 1237-11"],
            ].map(([mode, preavis, article]) => (
              <li key={mode} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="block font-medium text-sm">{mode}</span>
                  <span className="block text-muted-foreground text-xs">{preavis}</span>
                </span>
                <span className="shrink-0 text-muted-foreground text-xs">{article}</span>
              </li>
            ))}
          </ul>
          <LegalText>
            En cas de licenciement sans faute grave, le salarié ayant au moins 8 mois d&apos;ancienneté bénéficiera
            d&apos;une indemnité légale conformément à l&apos;art. L. 1234-9 C. trav.
          </LegalText>
        </>
      ),
    },
    isCDD && {
      title: "Rupture anticipée du contrat",
      content: (
        <>
          <Callout>
            Le présent CDD ne peut être rompu avant son terme qu&apos;en cas d&apos;accord amiable écrit, faute grave,
            force majeure, inaptitude constatée par le médecin du travail, ou embauche en CDI (art. L. 1243-1 C. trav.).
          </Callout>
          <LegalText>
            Toute rupture anticipée en dehors de ces cas ouvre droit à des dommages-intérêts correspondant au minimum
            aux salaires restant dus jusqu&apos;au terme.
          </LegalText>
        </>
      ),
    },
    contract.equipment_provided && {
      title: "Équipements fournis",
      content: (
        <>
          <LegalText>
            L&apos;employeur met à la disposition du salarié les équipements de protection individuelle (EPI) et les
            équipements professionnels nécessaires à l&apos;exercice de ses fonctions (art. L. 4121-1 C. trav.). Ces
            équipements demeurent la propriété de l&apos;employeur et devront être restitués en fin de contrat.
          </LegalText>
          {contract.equipment_details && <Callout label="Équipements fournis">{contract.equipment_details}</Callout>}
        </>
      ),
    },
    contract.custom_clauses && {
      title: "Clauses particulières",
      content: <LegalText>{contract.custom_clauses}</LegalText>,
    },
    {
      title: "Convention collective applicable",
      content: (
        <LegalText>
          Le présent contrat est régi par la{" "}
          <strong className="font-semibold text-foreground">
            Convention collective nationale des entreprises de sécurité privée
          </strong>{" "}
          (IDCC 1351, Brochure JO n° 3196), applicable à l&apos;ensemble du personnel. En cas de dispositions plus
          favorables au salarié, celles-ci priment sur les dispositions légales. Le texte intégral est consultable sur{" "}
          <em>legifrance.gouv.fr</em>.
        </LegalText>
      ),
    },
    {
      title: "Règlement intérieur et règles applicables",
      content: (
        <LegalText>
          Le salarié déclare avoir pris connaissance du règlement intérieur de l&apos;entreprise et s&apos;engage à le
          respecter ainsi que les consignes de sécurité et les directives de l&apos;employeur.
        </LegalText>
      ),
    },
    {
      title: "Protection des données personnelles (RGPD)",
      content: (
        <LegalText>
          Les données personnelles du salarié sont collectées et traitées conformément au Règlement (UE) 2016/679 (RGPD)
          et à la loi n° 78-17 du 6 janvier 1978 modifiée. La durée de conservation est de 5 ans après la fin du
          contrat. Le salarié dispose d&apos;un droit d&apos;accès, de rectification et d&apos;effacement en contactant
          l&apos;employeur, et peut introduire une réclamation auprès de la CNIL.
        </LegalText>
      ),
    },
  ]
    .filter(Boolean)
    .map((a, i) => ({ ...a, number: i + 1, id: `article-${i + 1}` }));

  const tocItems = [
    ...articleList.map(({ id, number, title }) => ({ id, number, title })),
    { id: "signatures", title: "Signatures" },
  ];

  // Message selon la personne connectée et l'avancement
  const nextStep = fullySigned
    ? "Le contrat est signé par les deux parties."
    : isCompany && !contract.isSigned
      ? "Le salarié signe en premier, sur le site ou dans l'app WeSafe. Vous pourrez signer ensuite."
      : isCompany && canSign
        ? "Le salarié a signé. Il ne manque que votre signature."
        : candidateCanSign && !candidateHasSignature
          ? "Pour signer, enregistrez d'abord votre signature manuscrite dans l'app WeSafe (Mon profil → Signature). Revenez ensuite ici."
          : candidateCanSign
            ? "Relisez le contrat puis signez-le avec le code reçu par email."
            : isCandidate && !contract.isSigned
              ? "Le contrat n'a pas encore été envoyé par l'entreprise."
              : isCandidate
                ? "Vous avez signé. L'entreprise doit maintenant signer."
                : null;

  const signRole = canSign ? "pro" : candidateCanSign && candidateHasSignature ? "candidat" : null;
  const signButton = signRole && (
    <Button onClick={() => setSignDialogOpen(true)} className="w-full rounded-full">
      <PenLine className="mr-1.5 size-4" aria-hidden="true" />
      Signer le contrat
    </Button>
  );

  return (
    <>
      <SignContractDialog
        open={signDialogOpen}
        onOpenChange={setSignDialogOpen}
        role={signRole}
        contract={contract}
        dc={dc}
        dd={dd}
        legalRepName={legalRepName}
        candidateName={candidateName}
        candidateEmail={contract.profiles?.email || dd?.email}
        companyEmail={contract.companies?.email || dc?.email}
        currentUser={currentUser}
        onSigned={(signedAt) =>
          setContract((c) =>
            signRole === "pro"
              ? { ...c, isProSigned: true, signed_at_company: signedAt }
              : { ...c, isSigned: true, signed_at_candidate: signedAt },
          )
        }
      />
      <div className="min-h-dvh bg-muted/30 px-4 pt-24 pb-16 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          {/* ── En-tête ─────────────────────────────────────────────────── */}
          <header className="flex flex-col gap-2">
            {isCandidate && contract.apply_id && (
              <Link
                href={`/dashboard/candidat/candidatures/${contract.apply_id}`}
                className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Retour à la candidature
              </Link>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-muted-foreground text-sm">{contractLabel}</span>
              <Pill className={toneClass(sigStatus.tone)}>{sigStatus.label}</Pill>
            </div>
            <h1 className="text-balance font-semibold text-[1.75rem] leading-tight tracking-[-0.02em] sm:text-[2rem]">
              {contract.job_title || "Contrat de travail"}
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {companyName} et {candidateName}
              {contract.start_date && ` · à partir du ${fr(contract.start_date)}`}
              {isCDD && contract.end_date && ` jusqu'au ${fr(contract.end_date)}`}
              {` · Réf. ${ref}`}
            </p>
          </header>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
            {/* ── Panneau : signatures, actions, sommaire ─────────────────── */}
            <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:order-2 lg:max-h-[calc(100dvh-7rem)]">
              <section
                aria-label="Avancement des signatures"
                className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs"
              >
                <SignatureSteps
                  steps={[
                    {
                      label: "Salarié",
                      name: candidateName,
                      signed: !!contract.isSigned,
                      at: contract.signed_at_candidate,
                    },
                    {
                      label: "Employeur",
                      name: companyName,
                      signed: !!contract.isProSigned,
                      at: contract.signed_at_company,
                    },
                  ]}
                />
                {nextStep && <p className="text-muted-foreground text-sm leading-relaxed">{nextStep}</p>}
                {(signButton || isCompany || isCandidate) && (
                  <div className="flex flex-col gap-2">
                    {signButton}
                    {(isCompany || isCandidate) && (
                      <Button variant="outline" className="w-full rounded-full" onClick={handleDownloadPdf}>
                        <Download className="mr-1.5 size-4" aria-hidden="true" />
                        Télécharger le PDF
                      </Button>
                    )}
                  </div>
                )}
              </section>

              <div className="hidden min-h-0 lg:flex lg:flex-col">
                <Toc items={tocItems} />
              </div>
            </aside>

            {/* ── Document ────────────────────────────────────────────────── */}
            <article
              aria-label="Contrat de travail"
              className="min-w-0 rounded-2xl border border-border/60 bg-card shadow-xs lg:order-1"
            >
              {articleList.map((a) => (
                <Article key={a.id} id={a.id} number={a.number} title={a.title}>
                  {a.content}
                </Article>
              ))}

              <Article id="signatures" title="Signatures">
                <p className="text-muted-foreground text-sm leading-relaxed">
                  Fait en deux exemplaires originaux, à {dc?.city || "—"}, le{" "}
                  {fr(contract.signed_at_candidate || contract.signed_at_company || contract.created_at)}. Chaque partie
                  reconnaît avoir reçu un exemplaire et avoir pris connaissance de l&apos;intégralité du contrat.
                </p>
                <div className="grid gap-6 sm:grid-cols-2">
                  <SigBlock
                    label="Employeur"
                    name={companyName}
                    sub={legalRepName !== "—" ? `${legalRepName}, ${legalRepRole.toLowerCase()}` : null}
                    signed={!!contract.isProSigned}
                    signedAt={contract.signed_at_company}
                    sigUrl={companySigUrl}
                    stampUrl={companyStampUrl}
                  />
                  <SigBlock
                    label="Salarié"
                    name={candidateName}
                    signed={!!contract.isSigned}
                    signedAt={contract.signed_at_candidate}
                    sigUrl={candidateSigUrl}
                    mention="« Lu et approuvé »"
                  />
                </div>
                {signButton && <div className="sm:max-w-xs">{signButton}</div>}
                {isCDD && (
                  <Callout tone="warning">
                    <strong className="font-semibold">Art. L. 1242-13 C. trav.</strong> Le contrat doit être transmis au
                    salarié dans les 2 jours ouvrables suivant l&apos;embauche. L&apos;absence de signature dans ce
                    délai peut entraîner la requalification en CDI.
                  </Callout>
                )}
              </Article>
            </article>
          </div>

          <p className="text-center text-muted-foreground text-xs">
            Document généré via WeSafe · Réf. {ref} · {fr(contract.created_at || new Date().toISOString())}
          </p>
        </div>
      </div>
    </>
  );
}
