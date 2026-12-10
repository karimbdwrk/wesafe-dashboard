"use client";

import { Suspense, useState } from "react";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import {
  ArrowLeft,
  Briefcase,
  ChevronRight,
  GraduationCap,
  Loader2,
  Shield,
  Smartphone,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WesafeLogo } from "@/components/wesafe-logo";
import { supabase } from "@/lib/supabase/supabaseClient";

import { CenterRegistration } from "./_components/center-registration";
import {
  BackButton,
  EmailStep,
  LoginHint,
  OtpStep,
  PasswordFields,
  passwordError,
  StepHeader,
  useSignupOtp,
} from "./_components/signup-steps";

const APPSTORE_URL = "https://apps.apple.com/fr/app/wesafe-recruitment/id6737527469";
const PLAYSTORE_URL = "https://play.google.com/store/apps/details?id=com.aizensecu.wesafe";

// ─── Sélection du rôle ────────────────────────────────────────────────────────

const ROLES = [
  { key: "pro", icon: Briefcase, title: "Professionnel", description: "Entreprise, agence de sécurité" },
  { key: "center", icon: GraduationCap, title: "Centre de formation", description: "Organisme de formation sécurité" },
  { key: "candidate", icon: Shield, title: "Candidat", description: "Agent de sécurité, SSIAP…" },
];

function RoleSelection({ onSelect }) {
  return (
    <div className="w-full max-w-md space-y-8">
      <div className="space-y-2 text-center">
        <h1 className="font-bold text-3xl tracking-tight">Créer un compte</h1>
        <p className="text-muted-foreground">Vous êtes...</p>
      </div>

      <div className="space-y-3">
        {ROLES.map(({ key, icon: Icon, title, description }) => (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            className="group flex w-full items-center gap-4 rounded-2xl border bg-card p-4 text-left transition-all hover:border-primary hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <Icon className="size-6" />
            </div>
            <div className="flex-1">
              <p className="font-semibold">{title}</p>
              <p className="mt-0.5 text-muted-foreground text-xs">{description}</p>
            </div>
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>

      <LoginHint />
    </div>
  );
}

// ─── Inscription Pro (3 étapes) ───────────────────────────────────────────────

function ProRegistration({ onBack }) {
  const router = useRouter();
  const signup = useSignupOtp();
  const [step, setStep] = useState(1);
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreateAccount(e) {
    e.preventDefault();
    const pwdError = passwordError(password, confirmPassword);
    if (pwdError) {
      toast.error(pwdError);
      return;
    }
    setLoading(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: signup.email,
        password,
        options: {
          data: { company_name: companyName, role: "company" },
        },
      });
      if (authError) throw authError;

      const userId = authData.user?.id;
      if (userId) {
        const { error: companyError } = await supabase.from("companies").insert({
          id: userId,
          name: companyName,
          email: signup.email,
          updated_at: new Date().toISOString(),
          subscription_status: "standard",
          company_status: "pending",
          last_minute_credits: 0,
        });
        if (companyError) throw companyError;
      }

      toast.success("Compte créé avec succès !");
      router.push("/dashboard");
    } catch (err) {
      toast.error(err?.message ?? "Erreur lors de la création du compte.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <BackButton onClick={step === 1 ? onBack : () => setStep((s) => s - 1)} />

      {/* Étape 1 — Email */}
      {step === 1 && (
        <EmailStep
          signup={signup}
          label="E-mail professionnel"
          placeholder="contact@votre-entreprise.fr"
          onDone={() => setStep(2)}
        />
      )}

      {/* Étape 2 — OTP */}
      {step === 2 && <OtpStep signup={signup} onDone={() => setStep(3)} onResend={() => setStep(1)} />}

      {/* Étape 3 — Mot de passe */}
      {step === 3 && (
        <>
          <StepHeader title="Créer votre compte">Plus qu'une étape pour rejoindre WeSafe.</StepHeader>

          <form onSubmit={handleCreateAccount} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="company">Nom de l'entreprise</Label>
              <Input
                id="company"
                type="text"
                placeholder="Sécurité Pro SAS"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
              />
            </div>

            <PasswordFields
              password={password}
              setPassword={setPassword}
              confirm={confirmPassword}
              setConfirm={setConfirmPassword}
            />

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
              Créer mon compte
            </Button>
          </form>
        </>
      )}
    </div>
  );
}

// ─── Message candidat ─────────────────────────────────────────────────────────

function CandidateMessage({ onBack }) {
  return (
    <div className="w-full max-w-md space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Retour
      </button>

      <div className="space-y-2 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary/10">
          <Smartphone className="size-8 text-primary" />
        </div>
        <h1 className="font-bold text-2xl tracking-tight">WeSafe, votre carrière dans la sécurité</h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          L'application pensée pour les agents de sécurité. Trouvez des missions, gérez vos contrats et boostez votre
          carrière — tout depuis votre smartphone.
        </p>
      </div>

      <div className="space-y-3">
        {[
          {
            icon: TrendingUp,
            title: "Des missions qui correspondent à votre profil",
            desc: "Algorithme de matching intelligent selon vos qualifications, disponibilités et localisation.",
          },
          {
            icon: Star,
            title: "Les meilleures entreprises de sécurité",
            desc: "Accédez à des centaines d'offres vérifiées d'agences et d'établissements partout en France.",
          },
          {
            icon: Users,
            title: "Gestion simplifiée de vos contrats",
            desc: "Signez vos contrats en ligne, consultez vos plannings et suivez vos paiements en temps réel.",
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="flex gap-3 rounded-xl border bg-card p-4">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Icon className="size-4 text-primary" />
            </div>
            <div>
              <p className="font-medium text-sm">{title}</p>
              <p className="mt-0.5 text-muted-foreground text-xs leading-relaxed">{desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-center font-medium text-sm">Téléchargez l'application gratuitement</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1 gap-2 bg-black text-white hover:bg-zinc-800">
            <a href={APPSTORE_URL} target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
              </svg>
              App Store
            </a>
          </Button>
          <Button asChild variant="outline" className="flex-1 gap-2">
            <a href={PLAYSTORE_URL} target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <path d="M3.18 23.76c.3.17.64.22.99.14l.11-.06 12.44-7.18-2.7-2.71zM.44 2.08A1.55 1.55 0 0 0 0 3.19v17.62c0 .43.16.83.44 1.11l.06.06 9.87-9.87v-.23zM20.13 10.4l-2.65-1.53-3 3 3 3 2.67-1.54c.76-.44.76-1.49-.02-1.93zM3.18.24l10.84 10.86 2.7-2.7L3.29.1A1.16 1.16 0 0 0 3.18.24z" />
              </svg>
              Google Play
            </a>
          </Button>
        </div>
      </div>

      <p className="text-center text-muted-foreground text-sm">
        Déjà un compte ?{" "}
        <Link prefetch={false} href="login" className="font-medium text-primary hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────

const ROLE_PARAMS = new Set(["pro", "center", "candidate"]);

/** Formulaire selon le rôle ; `?role=center` (ou pro, candidate) ouvre directement le bon parcours. */
function RegisterFlow() {
  const param = useSearchParams().get("role");
  const [role, setRole] = useState(ROLE_PARAMS.has(param) ? param : null);

  return (
    <>
      {role === null && <RoleSelection onSelect={setRole} />}
      {role === "pro" && <ProRegistration onBack={() => setRole(null)} />}
      {role === "center" && <CenterRegistration onBack={() => setRole(null)} />}
      {role === "candidate" && <CandidateMessage onBack={() => setRole(null)} />}
    </>
  );
}

export default function RegisterPage() {
  return (
    <div className="flex h-dvh">
      {/* Bouton retour */}
      <Link
        href="/"
        className="absolute top-4 left-4 z-10 flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Accueil
      </Link>

      <div className="flex w-full items-center justify-center bg-background p-8 lg:w-2/3">
        <div className="w-full max-w-md py-12 lg:py-20">
          <Link href="/" className="mb-8 flex justify-center">
            <WesafeLogo width={116} height={39} className="h-8 w-auto" priority />
          </Link>
          {/* useSearchParams exige une frontière Suspense pour le rendu statique */}
          <Suspense fallback={null}>
            <RegisterFlow />
          </Suspense>
        </div>
      </div>

      <div className="hidden bg-primary lg:flex lg:w-1/3 lg:flex-col lg:justify-between lg:p-12">
        <Image src="/W-fff.svg" alt="" aria-hidden="true" width={40} height={46} className="h-9 w-auto" />

        <div className="space-y-3 text-center">
          <h1 className="font-light text-4xl text-primary-foreground leading-tight">
            Rejoignez la nouvelle génération
            <br />
            du recrutement en sécurité
          </h1>
          <p className="text-primary-foreground/80 text-lg">
            Candidats, entreprises ou centres de formation : créez votre compte en quelques minutes.
          </p>
        </div>

        <blockquote className="space-y-2">
          <p className="text-primary-foreground/90 text-lg italic leading-relaxed">
            « On a construit WeSafe parce que le secteur de la sécurité méritait mieux qu&apos;un CV en PDF égaré dans
            une boîte mail. »
          </p>
          <footer className="text-primary-foreground/60 text-sm not-italic">— L&apos;équipe WeSafe</footer>
        </blockquote>
      </div>
    </div>
  );
}
