"use client";

import { useState } from "react";

import Link from "next/link";

import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Vérification de l'email par code à 6 chiffres (Edge Functions send/verify-signup-otp),
 * commune aux inscriptions entreprise et centre de formation.
 */
export function useSignupOtp() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);

  /** Envoie le code ; renvoie true si l'étape suivante peut s'afficher. */
  async function sendOtp() {
    if (!email) return false;
    setEmailError("");
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-signup-otp", { body: { email } });
      if (error?.context?.status === 409 || data?.error?.includes("existe déjà")) {
        setEmailError("Un compte existe déjà avec cet email.");
        return false;
      }
      if (error) throw error;
      toast.success("Code envoyé ! Vérifiez votre boîte mail.");
      return true;
    } catch {
      toast.error("Impossible d'envoyer le code. Réessayez.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  /** Vérifie le code ; renvoie true s'il est valide. */
  async function verifyOtp() {
    if (otp.length !== 6) return false;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-signup-otp", { body: { email, otp } });
      if (error) throw error;
      if (!data?.success) {
        const msg =
          data?.attemptsLeft !== undefined
            ? `Code incorrect — ${data.attemptsLeft} tentative${data.attemptsLeft > 1 ? "s" : ""} restante${data.attemptsLeft > 1 ? "s" : ""}.`
            : (data?.error ?? "Code invalide.");
        toast.error(msg);
        return false;
      }
      return true;
    } catch {
      toast.error("Erreur lors de la vérification. Réessayez.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  return { email, setEmail, emailError, setEmailError, otp, setOtp, loading, sendOtp, verifyOtp };
}

export function BackButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      Retour
    </button>
  );
}

export function StepHeader({ title, children }) {
  return (
    <div className="space-y-1">
      <h1 className="font-bold text-2xl tracking-tight">{title}</h1>
      <p className="text-muted-foreground text-sm">{children}</p>
    </div>
  );
}

export function LoginHint() {
  return (
    <p className="text-center text-muted-foreground text-sm">
      Déjà un compte ?{" "}
      <Link prefetch={false} href="/auth/login" className="font-medium text-primary hover:underline">
        Se connecter
      </Link>
    </p>
  );
}

/** Étape 1 — email. */
export function EmailStep({ signup, label, placeholder, onDone }) {
  const { email, setEmail, emailError, setEmailError, loading, sendOtp } = signup;

  return (
    <>
      <StepHeader title="Votre adresse e-mail">Nous vous enverrons un code de vérification à 6 chiffres.</StepHeader>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await sendOtp()) onDone();
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="email">{label}</Label>
          <Input
            id="email"
            type="email"
            placeholder={placeholder}
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setEmailError("");
            }}
            className={emailError ? "border-destructive focus-visible:ring-destructive" : ""}
            required
          />
          {emailError && (
            <p className="text-destructive text-xs">
              {emailError}{" "}
              <Link href="/auth/login" className="underline">
                Se connecter
              </Link>
            </p>
          )}
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
          Envoyer le code
        </Button>
      </form>

      <LoginHint />
    </>
  );
}

/** Étape 2 — code reçu par email. */
export function OtpStep({ signup, onDone, onResend }) {
  const { email, otp, setOtp, loading, verifyOtp } = signup;

  return (
    <>
      <StepHeader title="Vérification de l'e-mail">
        Entrez le code à 6 chiffres envoyé à <span className="font-medium text-foreground">{email}</span>.
      </StepHeader>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await verifyOtp()) onDone();
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="otp">Code de vérification</Label>
          <Input
            id="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            className="text-center font-mono text-xl tracking-[0.5em]"
            required
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
          {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
          Vérifier le code
        </Button>
      </form>

      <p className="text-center text-muted-foreground text-sm">
        Code non reçu ?{" "}
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={() => {
            setOtp("");
            onResend();
          }}
        >
          Renvoyer
        </button>
      </p>
    </>
  );
}

function PasswordInput({ id, value, onChange, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        placeholder={placeholder}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Mot de passe + confirmation. */
export function PasswordFields({ password, setPassword, confirm, setConfirm }) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="password">Mot de passe</Label>
        <PasswordInput id="password" value={password} onChange={setPassword} placeholder="8 caractères minimum" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">Confirmer le mot de passe</Label>
        <PasswordInput id="confirm" value={confirm} onChange={setConfirm} placeholder="••••••••" />
      </div>
    </>
  );
}

/** Même règle que l'inscription existante ; renvoie un message d'erreur ou null. */
export function passwordError(password, confirm) {
  if (password !== confirm) return "Les mots de passe ne correspondent pas.";
  if (password.length < 8) return "Le mot de passe doit contenir au moins 8 caractères.";
  return null;
}
