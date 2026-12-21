"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, Check, ChevronRight, Loader2, Mail, MapPin, Phone } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Press } from "@/components/landing/motion/press";
import { spring } from "@/components/landing/motion/springs";
import { PUBLISHER, PUBLISHER_MAP_URL } from "@/lib/publisher";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

// Table Supabase attendue : contact_messages
// Colonnes : id, name, email, subject, message, created_at

const CONTACT_EMAIL = PUBLISHER.email;

const SUBJECTS = [
  "Question générale",
  "Support technique",
  "Entreprise / partenariat",
  "Centre de formation",
  "Candidature / recrutement",
  "Presse & médias",
  "Autre",
];

const FormSchema = z.object({
  name: z.string().trim().min(2, { message: "Indiquez votre nom complet." }),
  email: z.string().trim().email({ message: "Cette adresse email ne semble pas valide." }),
  subject: z.string().min(1, { message: "Choisissez un sujet." }),
  message: z.string().trim().min(10, { message: "Votre message doit contenir au moins 10 caractères." }),
});

const CHANNELS = [
  { icon: Mail, label: "Email", value: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` },
  { icon: Phone, label: "Téléphone", value: PUBLISHER.phoneDisplay, href: `tel:${PUBLISHER.phone}` },
  // Adresse du siège (mentions légales et JSON-LD), sur deux lignes
  {
    icon: MapPin,
    label: "Adresse",
    value: PUBLISHER.street,
    detail: `${PUBLISHER.postalCode} ${PUBLISHER.city}`,
    href: PUBLISHER_MAP_URL,
    external: true,
  },
];

const SHORTCUTS = [
  { label: "Formules et tarifs", href: "/tarifs" },
  { label: "Trouver une formation", href: "/formations" },
  { label: "Supprimer mon compte", href: "/supprimer-mon-compte" },
];

export default function ContactPage() {
  const [sentTo, setSentTo] = useState(null);

  return (
    <MotionConfig reducedMotion="user">
      <div className="mt-16 min-h-screen bg-background">
        <header className="mx-auto max-w-6xl px-6 pt-12 pb-10 md:pt-16 md:pb-14">
          <p className="text-eyebrow text-primary">Contact</p>
          <h1 className="mt-3 text-balance font-(family-name:--font-heading) font-bold text-[2.5rem] text-foreground leading-[1.05] tracking-[-0.03em] md:text-[3.5rem]">
            Une question ? Écrivez-nous.
          </h1>
          <p className="mt-4 max-w-2xl text-body-lg text-muted-foreground">
            Une personne de l'équipe vous répond, généralement sous 24&nbsp;h en jours ouvrés.
          </p>
        </header>

        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-12 px-6 pb-24 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
          <section
            aria-label="Formulaire de contact"
            className="rounded-[28px] border border-border/70 bg-card p-6 shadow-[0_24px_60px_-40px_rgb(0_0_0/0.25)] md:p-10"
          >
            <AnimatePresence mode="wait" initial={false}>
              {sentTo ? (
                <Sent key="sent" email={sentTo} onReset={() => setSentTo(null)} />
              ) : (
                <ContactForm key="form" onSent={setSentTo} />
              )}
            </AnimatePresence>
          </section>

          <aside className="space-y-10">
            <div>
              <h2 className="px-1 font-semibold text-[0.8125rem] text-muted-foreground">Nous joindre directement</h2>
              <ul className="mt-2 divide-y divide-border/60 overflow-hidden rounded-[22px] border border-border/70 bg-card">
                {CHANNELS.map((c) => (
                  <li key={c.label}>
                    <ChannelRow {...c} />
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="px-1 font-semibold text-[0.8125rem] text-muted-foreground">
                Votre réponse est peut-être ici
              </h2>
              <ul className="mt-2 divide-y divide-border/60 overflow-hidden rounded-[22px] border border-border/70 bg-card">
                {SHORTCUTS.map((s) => (
                  <li key={s.href}>
                    <Link
                      href={s.href}
                      className="group flex h-12 items-center justify-between gap-3 px-4 font-medium text-[0.9375rem] text-foreground outline-none transition-colors [-webkit-tap-highlight-color:transparent] hover:bg-muted/50 focus-visible:bg-muted/60 active:bg-muted"
                    >
                      {s.label}
                      <ChevronRight
                        className="size-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </MotionConfig>
  );
}

/* ─── Coordonnées : ligne de liste groupée ─── */

function ChannelRow({ icon: Icon, label, value, detail, href, external }) {
  const content = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <Icon className="size-4 text-primary" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.75rem] text-muted-foreground">{label}</span>
        {/* Retour à la ligne plutôt que texte coupé sur petit écran ; une adresse email se coupe après « @ » */}
        <span className="block break-words font-medium text-[0.9375rem] text-foreground">
          {typeof value === "string" && value.includes("@") ? (
            <>
              {value.slice(0, value.indexOf("@") + 1)}
              <wbr />
              {value.slice(value.indexOf("@") + 1)}
            </>
          ) : (
            value
          )}
        </span>
        {detail && <span className="block break-words font-medium text-[0.9375rem] text-foreground">{detail}</span>}
      </span>
      {href && (
        <ArrowUpRight
          className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary"
          aria-hidden="true"
        />
      )}
    </>
  );
  const base = "flex items-center gap-3 px-4 py-3";
  if (!href) return <div className={base}>{content}</div>;
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        base,
        "group outline-none transition-colors [-webkit-tap-highlight-color:transparent] hover:bg-muted/50 focus-visible:bg-muted/60 active:bg-muted",
      )}
    >
      {content}
    </a>
  );
}

/* ─── Formulaire ─── */

const FIELD =
  "block w-full rounded-xl border border-input bg-background px-4 text-[1rem] text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20 dark:bg-input/30";

function ContactForm({ onSent }) {
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(FormSchema),
    // Validation au fil de la saisie, une fois le champ quitté : pas d'erreur avant d'avoir essayé
    mode: "onTouched",
    defaultValues: { name: "", email: "", subject: "", message: "" },
  });

  const onSubmit = async (data) => {
    const contactMessageId = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    const { error } = await supabase
      .from("contact_messages")
      .insert([{ ...data, id: contactMessageId, created_at: createdAt }]);

    if (error) {
      toast.error("Le message n'a pas pu être envoyé", {
        description: `Réessayez dans un instant ou écrivez-nous à ${CONTACT_EMAIL}.`,
      });
      return;
    }

    onSent(data.email);

    supabase.functions
      .invoke("send-contact-email", {
        body: { ...data, contact_message_id: contactMessageId, created_at: createdAt },
      })
      .then(({ error: emailError }) => {
        if (emailError) console.error("[send-contact-email] erreur:", emailError);
      });
  };

  // ⌘/Ctrl + Entrée depuis le message : envoi direct
  const submitOnShortcut = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit(onSubmit)();
    }
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={spring.ui}
      onSubmit={handleSubmit(onSubmit, (errs) => setFocus(Object.keys(errs)[0]))}
      noValidate
      className="space-y-6"
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="name" label="Nom complet" error={errors.name}>
          <input
            id="name"
            autoComplete="name"
            placeholder="Jean Dupont"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "name-error" : undefined}
            className={cn(FIELD, "h-12")}
            {...register("name")}
          />
        </Field>
        <Field id="email" label="Adresse email" error={errors.email}>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            placeholder="jean@exemple.fr"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "email-error" : undefined}
            className={cn(FIELD, "h-12")}
            {...register("email")}
          />
        </Field>
      </div>

      <Controller
        control={control}
        name="subject"
        render={({ field }) => (
          <SubjectPicker
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            inputRef={field.ref}
            error={errors.subject}
          />
        )}
      />

      <Field id="message" label="Message" error={errors.message}>
        <textarea
          id="message"
          rows={6}
          placeholder="Décrivez votre demande…"
          onKeyDown={submitOnShortcut}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "message-error" : undefined}
          className={cn(FIELD, "min-h-40 resize-y py-3 leading-relaxed")}
          {...register("message")}
        />
      </Field>

      <div className="flex flex-col-reverse items-stretch gap-4 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[0.8125rem] text-muted-foreground">
          Vos données servent uniquement à vous répondre.{" "}
          <Link href="/politique-de-confidentialite" className="text-primary underline-offset-2 hover:underline">
            Confidentialité
          </Link>
        </p>
        <Press className="w-full sm:w-auto">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-7 font-semibold text-[0.9375rem] text-primary-foreground outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-70 sm:w-auto"
          >
            {isSubmitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {isSubmitting ? "Envoi…" : "Envoyer le message"}
          </button>
        </Press>
      </div>
    </motion.form>
  );
}

function Field({ id, label, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block px-0.5 font-semibold text-[0.875rem] text-foreground">
        {label}
      </label>
      {children}
      <FieldError id={`${id}-error`} error={error} />
    </div>
  );
}

function FieldError({ id, error }) {
  return (
    <AnimatePresence initial={false}>
      {error && (
        <motion.p
          id={id}
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={spring.snappy}
          className="mt-2 px-0.5 text-[0.8125rem] text-destructive"
        >
          {error.message}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/* ─── Sujet : pastilles à choix unique (un tap au lieu d'une liste déroulante) ─── */

function SubjectPicker({ value, onChange, onBlur, inputRef, error }) {
  return (
    <div>
      <p id="subject-label" className="mb-2 px-0.5 font-semibold text-[0.875rem] text-foreground">
        Sujet
      </p>
      <div
        {...{
          role: "radiogroup",
          "aria-labelledby": "subject-label",
          "aria-invalid": Boolean(error),
          "aria-describedby": error ? "subject-error" : undefined,
        }}
        className="flex flex-wrap gap-2"
      >
        {SUBJECTS.map((s, i) => {
          const active = s === value;
          return (
            <button
              key={s}
              ref={i === 0 ? inputRef : undefined}
              type="button"
              {...{ role: "radio", "aria-checked": active }}
              // Un seul arrêt de tabulation dans le groupe : la pastille choisie (ou la première)
              tabIndex={active || (!value && i === 0) ? 0 : -1}
              onClick={() => onChange(s)}
              onBlur={onBlur}
              onKeyDown={(e) => {
                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!step) return;
                e.preventDefault();
                const next = SUBJECTS[(i + step + SUBJECTS.length) % SUBJECTS.length];
                onChange(next);
                e.currentTarget.parentElement?.children[SUBJECTS.indexOf(next)]?.focus();
              }}
              className={cn(
                "relative h-10 rounded-full border px-4 font-semibold text-[0.875rem] outline-none transition-[color,border-color] [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70",
                active
                  ? "border-transparent text-background"
                  : error
                    ? "border-destructive/50 text-foreground hover:bg-muted/60"
                    : "border-border text-foreground hover:bg-muted/60",
              )}
            >
              {active && (
                <motion.span
                  layoutId="contact-subject"
                  transition={spring.ui}
                  className="absolute inset-0 rounded-full bg-foreground"
                />
              )}
              <span className="relative">{s}</span>
            </button>
          );
        })}
      </div>
      <FieldError id="subject-error" error={error} />
    </div>
  );
}

/* ─── Confirmation ─── */

function Sent({ email, onReset }) {
  const rootRef = useRef(null);
  const headingRef = useRef(null);
  useEffect(() => {
    // Le focus suit le changement d'écran : lecteurs d'écran et clavier ne restent pas sur un bouton disparu
    headingRef.current?.focus({ preventScroll: true });
    // La carte rétrécit : si son haut est passé sous l'en-tête fixe, on la ramène juste en dessous
    const top = rootRef.current?.closest("section")?.getBoundingClientRect().top ?? 0;
    if (top < 80) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: window.scrollY + top - 96, behavior: reduce ? "auto" : "smooth" });
    }
  }, []);

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={spring.ui}
      className="flex min-h-96 flex-col items-center justify-center py-8 text-center"
    >
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ ...spring.snappy, delay: 0.08 }}
        className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground"
      >
        <Check className="size-8" strokeWidth={2.5} aria-hidden="true" />
      </motion.span>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mt-6 font-semibold text-[1.5rem] text-foreground tracking-[-0.02em] outline-none"
      >
        Message envoyé
      </h2>
      <p className="mt-2 max-w-sm text-[0.9375rem] text-muted-foreground leading-relaxed">
        Merci. Nous vous répondrons à <span className="font-medium text-foreground">{email}</span>, généralement sous
        24&nbsp;h.
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-8 inline-flex h-10 items-center rounded-full bg-muted px-5 font-semibold text-[0.875rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70"
      >
        Envoyer un autre message
      </button>
    </motion.div>
  );
}
