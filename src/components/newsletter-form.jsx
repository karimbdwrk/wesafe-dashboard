"use client";

import { useState } from "react";

import { Send } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";

import { Press } from "@/components/landing/motion/press";
import { spring } from "@/components/landing/motion/springs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NEWSLETTER_ROLES } from "@/lib/newsletter";
import { supabase } from "@/lib/supabase/supabaseClient";

/** Formulaire d'inscription à la newsletter (e-mail + profil), utilisé en fin de page d'accueil. */
export function NewsletterForm({ className = "" }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);

  const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const emailValid = EMAIL_REGEX.test(email.trim());
  const showEmailError = emailTouched && email !== "" && !emailValid;
  const canSubmit = emailValid && role !== "" && !loading;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setLoading(true);
    const { error } = await supabase.from("newsletter_subscribers").insert({ email: email.trim().toLowerCase(), role });
    setLoading(false);
    if (error && error.code !== "23505") {
      toast.error("Une erreur est survenue. Réessayez plus tard.");
    } else {
      toast.success("Inscription confirmée ! Merci 🎉");
      setEmail("");
      setRole("");
      setEmailTouched(false);
    }
  };

  return (
    <div className={className}>
      <form onSubmit={handleSubmit} className="mx-auto flex max-w-xl flex-col items-start gap-3 sm:flex-row">
        <div className="w-full flex-1">
          <Input
            type="email"
            aria-label="Adresse e-mail"
            autoComplete="email"
            placeholder="votre@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setEmailTouched(true)}
            className={`h-11 w-full rounded-[16px] ${showEmailError ? "border-destructive focus-visible:ring-destructive" : ""}`}
          />
          <AnimatePresence initial={false}>
            {showEmailError && (
              <motion.p
                key="email-error"
                role="alert"
                className="overflow-hidden text-left text-destructive text-xs"
                initial={{ height: 0, opacity: 0, y: -4 }}
                animate={{ height: "auto", opacity: 1, y: 0 }}
                exit={{ height: 0, opacity: 0, y: -4 }}
                transition={spring.snappy}
              >
                <span className="block pt-1">Adresse email invalide (ex : nom@domaine.fr)</span>
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger
            aria-label="Votre profil"
            className="h-11! w-full rounded-[16px] bg-background px-3.5 text-[0.9375rem] shadow-sm data-[placeholder]:text-muted-foreground sm:w-56"
          >
            <SelectValue placeholder="Je suis…" />
          </SelectTrigger>
          <SelectContent
            position="popper"
            sideOffset={4}
            className="rounded-2xl border-foreground/10 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.3)]"
          >
            {NEWSLETTER_ROLES.map((r) => (
              <SelectItem key={r.key} value={r.key} className="min-h-9 rounded-xl pl-2.5 max-md:min-h-11">
                {r.option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Press className="flex w-full sm:w-auto">
          <Button
            type="submit"
            disabled={!canSubmit}
            className="h-11 w-full gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary font-semibold text-primary-foreground tracking-[-0.01em] sm:w-auto"
          >
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            S&apos;inscrire
          </Button>
        </Press>
      </form>

      <p className="mt-4 text-muted-foreground text-xs">
        En vous inscrivant, vous acceptez notre{" "}
        <a
          href="/politique-de-confidentialite"
          className="underline underline-offset-2 transition-colors hover:text-foreground"
        >
          politique de confidentialité
        </a>
        . Désinscription à tout moment.
      </p>
    </div>
  );
}
