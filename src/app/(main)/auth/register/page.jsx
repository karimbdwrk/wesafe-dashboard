"use client";

import { Suspense, useState } from "react";

import { useSearchParams } from "next/navigation";

import { Briefcase, ChevronRight, GraduationCap, Shield } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { spring } from "@/components/landing/motion/springs";

import { AuthHeading, AuthShell } from "../_components/auth-shell";
import { CandidateRegistration } from "./_components/candidate-registration";
import { CenterRegistration } from "./_components/center-registration";
import { ProRegistration } from "./_components/pro-registration";
import { LoginHint } from "./_components/signup-steps";

// ─── Sélection du rôle ────────────────────────────────────────────────────────

const ROLES = [
  { key: "pro", icon: Briefcase, title: "Professionnel", description: "Entreprise, agence de sécurité" },
  { key: "center", icon: GraduationCap, title: "Centre de formation", description: "Organisme de formation sécurité" },
  { key: "candidate", icon: Shield, title: "Candidat", description: "Agent de sécurité, SSIAP…" },
];

function RoleSelection({ onSelect }) {
  return (
    <div className="space-y-8">
      <AuthHeading title="Créer un compte">Choisissez votre profil pour commencer.</AuthHeading>

      {/* Une seule liste groupée : trois choix d'une même question */}
      <div className="overflow-hidden rounded-2xl border bg-card">
        {ROLES.map(({ key, icon: Icon, title, description }) => (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            className="group flex w-full items-center gap-4 px-4 py-3.5 text-left outline-none transition-colors not-last:border-b hover:bg-muted/60 focus-visible:bg-muted/60 active:bg-muted"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-[0.9375rem]">{title}</span>
              <span className="block text-muted-foreground text-sm sm:truncate">{description}</span>
            </span>
            <ChevronRight
              className="size-4 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>

      <LoginHint />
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
    // Fondu enchaîné court entre le choix du profil et le parcours (pas de glissement : aucun geste ne le lance)
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={role ?? "choice"}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={spring.snappy}
        // Champs et bouton principal à la même hauteur que sur la connexion
        className="[&_button[type=submit]]:h-11 [&_button[type=submit]]:rounded-xl [&_input:not([type=checkbox])]:h-11 [&_input]:rounded-xl"
      >
        {role === null && <RoleSelection onSelect={setRole} />}
        {role === "pro" && <ProRegistration onBack={() => setRole(null)} />}
        {role === "center" && <CenterRegistration onBack={() => setRole(null)} />}
        {role === "candidate" && <CandidateRegistration onBack={() => setRole(null)} />}
      </motion.div>
    </AnimatePresence>
  );
}

export default function RegisterPage() {
  return (
    <AuthShell variant="register">
      {/* useSearchParams exige une frontière Suspense pour le rendu statique */}
      <Suspense fallback={null}>
        <RegisterFlow />
      </Suspense>
    </AuthShell>
  );
}
