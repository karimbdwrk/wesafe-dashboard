"use client";

/**
 * Actions d'un candidat sur une offre (site) : favori et candidature.
 * Visiteur non connecté : le favori et « Postuler » invitent à télécharger
 * l'app (création de compte) ou à se connecter.
 */
import { useState } from "react";

import Link from "next/link";

import { Bookmark, CheckCircle2, GraduationCap, Loader2, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { AppStoreBadges } from "@/components/app-store-badges";
import { Press } from "@/components/landing/motion/press";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applyBlocker, applyToJob, toggleWish, useCandidateJobs } from "@/lib/candidate/job-actions";
import { cn } from "@/lib/utils";

const PRIMARY_BUTTON =
  "inline-flex h-11 items-center gap-2 rounded-full bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-[0.9375rem] text-primary-foreground tracking-[-0.01em] shadow-[0_6px_20px_-6px_var(--brand-glow)] outline-none transition-[filter] hover:brightness-110 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60";

const loginHref = (job) => `/auth/login?next=${encodeURIComponent(`/jobs/${job.id}`)}`;

/* ─── Fenêtre générique : icône, titre, texte, contenu ─── */

function InfoDialog({ open, onOpenChange, icon: Icon, title, description, children }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-[28px] p-7 text-center">
        <DialogHeader className="items-center gap-3">
          <div className="flex size-14 items-center justify-center rounded-[18px] bg-primary/10">
            <Icon className="size-7 text-primary" aria-hidden="true" />
          </div>
          <DialogTitle className="text-center text-[1.25rem] tracking-[-0.01em]">{title}</DialogTitle>
          <DialogDescription className="text-center leading-relaxed">{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Visiteur non connecté : créer son compte dans l'app, ou se connecter. */
function JoinDialog({ open, onOpenChange, job, reason }) {
  return (
    <InfoDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={Smartphone}
      title={reason === "wish" ? "Enregistrez vos offres préférées" : "Postulez avec votre compte WeSafe"}
      description={
        reason === "wish"
          ? "Créez votre compte gratuit dans l'app WeSafe pour garder vos offres en favoris, ici comme sur votre téléphone."
          : "Créez votre compte gratuit dans l'app WeSafe : vos documents y sont vérifiés une fois, puis vous postulez en un clic, depuis l'app ou le site."
      }
    >
      <AppStoreBadges height={40} className="mt-2 justify-center" />
      <p className="mt-4 text-[0.875rem] text-muted-foreground">
        Déjà un compte ?{" "}
        <Link href={loginHref(job)} className="font-semibold text-primary hover:underline">
          Se connecter
        </Link>
      </p>
    </InfoDialog>
  );
}

/* ─── Favori ─── */

export function WishButton({ job, className }) {
  const { status, wished } = useCandidateJobs();
  const [joinOpen, setJoinOpen] = useState(false);
  if (status === "other" || status === "loading") return null;
  const active = wished.has(job.id);

  async function onClick() {
    if (status === "anon") return setJoinOpen(true);
    try {
      const now = await toggleWish(job.id);
      toast.success(now ? "Ajoutée aux favoris" : "Retirée des favoris");
    } catch {
      toast.error("Impossible de modifier vos favoris.");
    }
  }

  return (
    <>
      <Press>
        <button
          type="button"
          onClick={onClick}
          aria-pressed={active}
          aria-label={active ? "Retirer des favoris" : "Ajouter aux favoris"}
          title={active ? "Retirer des favoris" : "Ajouter aux favoris"}
          className={cn(
            "flex size-10 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
            active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground hover:text-foreground",
            className,
          )}
        >
          <Bookmark className={cn("size-[1.125rem]", active && "fill-current")} aria-hidden="true" />
        </button>
      </Press>
      <JoinDialog open={joinOpen} onOpenChange={setJoinOpen} job={job} reason="wish" />
    </>
  );
}

/* ─── Candidature ─── */

export function ApplyButton({ job }) {
  const { status, applied } = useCandidateJobs();
  const [dialog, setDialog] = useState(null); // join | app | beginner | unverified | confirm
  const [sending, setSending] = useState(false);

  if (status === "candidate" && applied.has(job.id)) {
    return (
      <Link
        href="/dashboard/candidat/candidatures"
        className="inline-flex h-11 items-center gap-2 rounded-full bg-emerald-500/10 px-5 font-semibold text-[0.9375rem] text-emerald-700 outline-none transition-colors hover:bg-emerald-500/15 focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:text-emerald-300"
      >
        <CheckCircle2 className="size-4" aria-hidden="true" />
        Candidature envoyée
      </Link>
    );
  }

  function onClick() {
    if (status === "anon") return setDialog("join");
    if (status !== "candidate") return setDialog("app");
    setDialog(applyBlocker(job) ?? "confirm");
  }

  async function confirm() {
    setSending(true);
    try {
      await applyToJob(job);
      setDialog(null);
      toast.success("Candidature envoyée", {
        description: "Vous serez prévenu de son avancement. Suivez-la dans Mes candidatures.",
      });
    } catch (e) {
      toast.error(e?.code === "P0001" && e.message ? e.message : "La candidature n'a pas pu être envoyée. Réessayez.");
    } finally {
      setSending(false);
    }
  }

  const close = (open) => !open && setDialog(null);

  return (
    <>
      <Press>
        <button type="button" onClick={onClick} disabled={status === "loading"} className={PRIMARY_BUTTON}>
          Postuler
        </button>
      </Press>

      <JoinDialog open={dialog === "join"} onOpenChange={close} job={job} reason="apply" />

      {/* Entreprise, centre, admin : la candidature est réservée aux candidats */}
      <InfoDialog
        open={dialog === "app"}
        onOpenChange={close}
        icon={Smartphone}
        title="Réservé aux candidats"
        description="Seul un compte candidat peut postuler à une offre. Créez-le gratuitement dans l'app WeSafe."
      >
        <AppStoreBadges height={40} className="mt-2 justify-center" />
      </InfoDialog>

      <InfoDialog
        open={dialog === "beginner"}
        onOpenChange={close}
        icon={GraduationCap}
        title="Carte professionnelle requise"
        description="Pour postuler, il faut une carte professionnelle CNAPS. Formez-vous avec un centre partenaire, puis ajoutez votre carte dans vos documents professionnels (app WeSafe)."
      >
        <Link
          href="/formations"
          className="mx-auto mt-2 inline-flex h-10 items-center rounded-full bg-primary px-5 font-semibold text-[0.875rem] text-primary-foreground hover:brightness-110"
        >
          Voir les formations
        </Link>
      </InfoDialog>

      <InfoDialog
        open={dialog === "unverified"}
        onOpenChange={close}
        icon={ShieldCheck}
        title="Profil pas encore vérifié"
        description="Votre profil doit être vérifié par notre équipe pour postuler. Complétez votre pièce d'identité et vos documents professionnels dans l'app WeSafe."
      >
        <AppStoreBadges height={40} className="mt-2 justify-center" />
      </InfoDialog>

      <Dialog open={dialog === "confirm"} onOpenChange={(o) => !o && !sending && setDialog(null)}>
        <DialogContent className="max-w-sm rounded-[28px] p-7">
          <DialogHeader className="gap-2">
            <DialogTitle className="text-[1.25rem] tracking-[-0.01em]">Postuler à cette offre ?</DialogTitle>
            <DialogDescription className="leading-relaxed">
              <strong className="text-foreground">{job.title}</strong>
              {job.companies?.name ? ` · ${job.companies.name}` : ""}
              <br />
              L'entreprise verra votre profil et vos documents vérifiés.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDialog(null)}
              disabled={sending}
              className="inline-flex h-11 items-center rounded-full bg-muted px-5 font-semibold text-[0.9375rem] outline-none hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              Annuler
            </button>
            <button type="button" onClick={confirm} disabled={sending} className={PRIMARY_BUTTON}>
              {sending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Envoyer ma candidature
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Indicateurs discrets d'une ligne de liste (non cliquables). */
export function JobRowMarks({ jobId }) {
  const { status, applied, wished } = useCandidateJobs();
  if (status !== "candidate") return null;
  const isApplied = applied.has(jobId);
  const isWished = wished.has(jobId);
  if (!isApplied && !isWished) return null;
  return (
    <span className="mt-1.5 flex items-center gap-2 font-medium text-[0.75rem]">
      {isApplied && (
        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          Déjà postulé
        </span>
      )}
      {isWished && (
        <span className="inline-flex items-center gap-1 text-primary">
          <Bookmark className="size-3.5 fill-current" aria-hidden="true" />
          Favori
        </span>
      )}
    </span>
  );
}
