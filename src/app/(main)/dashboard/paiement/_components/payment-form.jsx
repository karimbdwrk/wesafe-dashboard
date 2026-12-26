"use client";

// Formulaire de paiement du site : coordonnées de facturation, n° de TVA et bouton sont à nous ;
// seul le champ de paiement (carte, Apple Pay / Google Pay…) vient de Stripe (PaymentElement).
// Session Stripe en `ui_mode: elements` : TVA, facture, abonnement et webhook inchangés.
import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { PaymentElement, useCheckout } from "@stripe/react-stripe-js/checkout";
import { AlertCircle, Loader2, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { BILLING_COUNTRIES, normalizeVat, vatIdType } from "@/lib/billing/billing-countries";
import { cn } from "@/lib/utils";

import { amountOf, OrderSummary } from "./order-summary";

const PAYMENT_ELEMENT_OPTIONS = {
  layout: { type: "accordion", defaultCollapsed: false, radios: "always", spacedAccordionItems: true },
  // Nom, e-mail et adresse sont saisis dans notre formulaire et transmis à la confirmation
  fields: { billingDetails: { name: "never", email: "never", address: "never" } },
  // Pas d'invitation à créer un compte Link dans le formulaire
  wallets: { link: "never" },
};

function Field({ id, label, error, hint, className, children }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} className="font-medium text-[13px]">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs">
          {error}
        </p>
      ) : (
        hint && <p className="text-muted-foreground text-xs">{hint}</p>
      )}
    </div>
  );
}

function Section({ step, title, description, children }) {
  return (
    <section className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary text-xs">
          {step}
        </span>
        <div>
          <h2 className="font-semibold text-[1.0625rem] tracking-[-0.01em]">{title}</h2>
          {description && <p className="mt-0.5 text-muted-foreground text-sm">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Suggestions d'adresse en France (api-adresse.data.gouv.fr), saisie libre possible. */
function useAddressSuggestions(query, enabled) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!enabled || query.trim().length < 4) {
      setItems([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=5`, {
          signal: controller.signal,
        });
        const json = await res.json();
        setItems(
          (json.features ?? []).map((f) => ({
            label: f.properties.label,
            line1: f.properties.name,
            postal_code: f.properties.postcode,
            city: f.properties.city,
          })),
        );
      } catch {
        // pas de suggestion : saisie libre
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);
  return items;
}

export function PaymentFormSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[340px] rounded-2xl" />
        <Skeleton className="h-[260px] rounded-2xl" />
      </div>
      <Skeleton className="order-first h-[300px] rounded-2xl lg:order-last" />
    </div>
  );
}

function Notice({ title, children, action }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border/60 bg-card p-8 text-center shadow-xs">
      <h2 className="font-semibold text-lg">{title}</h2>
      <p className="text-muted-foreground text-sm">{children}</p>
      {action}
    </div>
  );
}

export function PaymentForm({ defaults, cancelPath, onCancel }) {
  const state = useCheckout();
  const session = state.type === "success" ? state.checkout : null;

  const [form, setForm] = useState(() => ({
    name: defaults?.name ?? "",
    line1: defaults?.address?.line1 ?? "",
    line2: defaults?.address?.line2 ?? "",
    postal_code: defaults?.address?.postal_code ?? "",
    city: defaults?.address?.city ?? "",
    country: defaults?.address?.country ?? "FR",
    vat: "",
    email: "",
  }));
  const [errors, setErrors] = useState({});
  const [payError, setPayError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const errorRef = useRef(null);
  const suggestions = useAddressSuggestions(form.line1, suggestOpen && form.country === "FR");

  const set = (key) => (e) => {
    const value = typeof e === "string" ? e : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((err) => ({ ...err, [key]: undefined }));
  };

  if (state.type === "loading") return <PaymentFormSkeleton />;
  if (state.type === "error") {
    return (
      <Notice
        title="Paiement indisponible"
        action={
          <Button variant="outline" onClick={onCancel}>
            Revenir
          </Button>
        }
      >
        {state.error.message || "Le paiement n'a pas pu être chargé. Réessayez dans un instant."}
      </Notice>
    );
  }
  if (session.status.type === "complete") {
    return (
      <Notice
        title="Paiement déjà effectué"
        action={
          <Button asChild>
            <Link href={cancelPath?.split("?")[0] ?? "/dashboard"}>Continuer</Link>
          </Button>
        }
      >
        Ce paiement a bien été reçu. Il apparaîtra dans votre espace d'ici quelques instants.
      </Notice>
    );
  }
  if (session.status.type === "expired") {
    return (
      <Notice
        title="Ce paiement a expiré"
        action={
          <Button variant="outline" onClick={onCancel}>
            Recommencer
          </Button>
        }
      >
        Aucun montant n'a été prélevé. Relancez l'achat depuis votre espace.
      </Notice>
    );
  }

  const needsEmail = !session.email;
  const isSubscription = Boolean(session.recurring);
  const total = amountOf(session, session.total.total);

  function validate() {
    const err = {};
    if (!form.name.trim()) err.name = "Indiquez le nom ou la raison sociale à faire figurer sur la facture.";
    if (!form.line1.trim()) err.line1 = "Indiquez l'adresse.";
    if (!form.postal_code.trim()) err.postal_code = "Indiquez le code postal.";
    else if (form.country === "FR" && !/^\d{5}$/.test(form.postal_code.trim()))
      err.postal_code = "5 chiffres attendus.";
    if (!form.city.trim()) err.city = "Indiquez la ville.";
    if (needsEmail && !/^\S+@\S+\.\S+$/.test(form.email.trim())) err.email = "Adresse e-mail invalide.";
    return err;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setPayError(null);
    const err = validate();
    setErrors(err);
    if (Object.keys(err).length) return;

    setSubmitting(true);
    try {
      if (needsEmail) {
        const res = await session.updateEmail(form.email.trim());
        if (res.type === "error") {
          setErrors({ email: res.error.message });
          return;
        }
      }

      const vat = normalizeVat(form.vat);
      if (vat) {
        const res = await session.updateTaxIdInfo({
          taxId: { type: vatIdType(form.country), value: vat },
          businessName: form.name.trim(),
        });
        if (res.type === "error") {
          setErrors({ vat: "Numéro de TVA non reconnu. Vérifiez-le ou laissez le champ vide." });
          return;
        }
      } else if (session.taxIdInfo) {
        await session.updateTaxIdInfo(null);
      }

      // Adresse transmise avant la confirmation (Stripe refuse `billingAddress` dans confirm())
      const address = await session.updateBillingAddress({
        name: form.name.trim(),
        address: {
          country: form.country,
          line1: form.line1.trim(),
          line2: form.line2.trim() || null,
          postal_code: form.postal_code.trim(),
          city: form.city.trim(),
        },
      });
      if (address.type === "error") {
        setPayError(address.error.message || "Adresse de facturation refusée : vérifiez-la.");
        return;
      }

      const res = await session.confirm({ redirect: "always" });
      // Réussite : Stripe renvoie sur la page de confirmation du site
      if (res.type === "error") {
        setPayError(res.error.message || "Le paiement n'a pas abouti. Vérifiez vos informations et réessayez.");
        requestAnimationFrame(() => errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
        return;
      }
    } catch (err) {
      console.error("[paiement]", err);
      setPayError("Le paiement n'a pas abouti. Réessayez dans un instant.");
      return;
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        <Section step="1" title="Coordonnées de facturation" description="Elles figureront sur votre facture.">
          <div className="grid gap-4 sm:grid-cols-6">
            {needsEmail ? (
              <Field id="pay-email" label="E-mail de facturation" error={errors.email} className="sm:col-span-6">
                <Input
                  id="pay-email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={set("email")}
                  aria-invalid={Boolean(errors.email)}
                />
              </Field>
            ) : (
              <p className="text-muted-foreground text-sm sm:col-span-6">
                Facture envoyée à <span className="font-medium text-foreground">{session.email}</span>
              </p>
            )}
            <Field id="pay-name" label="Nom ou raison sociale" error={errors.name} className="sm:col-span-6">
              <Input
                id="pay-name"
                autoComplete="organization"
                value={form.name}
                onChange={set("name")}
                aria-invalid={Boolean(errors.name)}
              />
            </Field>
            <Field id="pay-line1" label="Adresse" error={errors.line1} className="relative sm:col-span-6">
              <Input
                id="pay-line1"
                autoComplete="address-line1"
                value={form.line1}
                onChange={(e) => {
                  set("line1")(e);
                  setSuggestOpen(true);
                }}
                onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
                aria-invalid={Boolean(errors.line1)}
                aria-autocomplete="list"
              />
              {suggestOpen && suggestions.length > 0 && (
                <ul className="absolute top-full right-0 left-0 z-20 mt-1 overflow-hidden rounded-lg border bg-popover py-1 shadow-lg">
                  {suggestions.map((s) => (
                    <li key={s.label}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm hover:bg-accent"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setForm((f) => ({ ...f, line1: s.line1, postal_code: s.postal_code, city: s.city }));
                          setErrors((err) => ({ ...err, line1: undefined, postal_code: undefined, city: undefined }));
                          setSuggestOpen(false);
                        }}
                      >
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
            <Field id="pay-line2" label="Complément (facultatif)" className="sm:col-span-6">
              <Input
                id="pay-line2"
                autoComplete="address-line2"
                placeholder="Bâtiment, étage…"
                value={form.line2}
                onChange={set("line2")}
              />
            </Field>
            <Field id="pay-postal" label="Code postal" error={errors.postal_code} className="sm:col-span-2">
              <Input
                id="pay-postal"
                autoComplete="postal-code"
                inputMode={form.country === "FR" ? "numeric" : undefined}
                value={form.postal_code}
                onChange={set("postal_code")}
                aria-invalid={Boolean(errors.postal_code)}
              />
            </Field>
            <Field id="pay-city" label="Ville" error={errors.city} className="sm:col-span-4">
              <Input
                id="pay-city"
                autoComplete="address-level2"
                value={form.city}
                onChange={set("city")}
                aria-invalid={Boolean(errors.city)}
              />
            </Field>
            <Field id="pay-country" label="Pays" className="sm:col-span-3">
              <Select value={form.country} onValueChange={set("country")}>
                <SelectTrigger id="pay-country" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BILLING_COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              id="pay-vat"
              label="N° de TVA intracommunautaire (facultatif)"
              error={errors.vat}
              hint="Ajouté à la facture."
              className="sm:col-span-3"
            >
              <Input
                id="pay-vat"
                placeholder="FR12345678901"
                value={form.vat}
                onChange={set("vat")}
                aria-invalid={Boolean(errors.vat)}
              />
            </Field>
          </div>
        </Section>

        <Section step="2" title="Moyen de paiement">
          <PaymentElement options={PAYMENT_ELEMENT_OPTIONS} />
        </Section>

        {payError && (
          <div
            ref={errorRef}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-destructive text-sm"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {payError}
          </div>
        )}

        <div className="flex flex-col gap-3">
          <Button type="submit" size="lg" className="h-12 w-full text-[15px]" disabled={submitting}>
            {submitting ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            ) : (
              <Lock className="mr-2 size-4" aria-hidden />
            )}
            {isSubscription ? `S'abonner · ${total} TTC` : `Payer ${total} TTC`}
          </Button>
          <p className="text-center text-muted-foreground text-xs leading-relaxed">
            En confirmant, vous acceptez les{" "}
            <Link
              href="/conditions-generales-de-vente"
              target="_blank"
              className="underline underline-offset-2 hover:text-foreground"
            >
              conditions générales de vente
            </Link>
            {isSubscription && " et le renouvellement automatique de l'abonnement jusqu'à sa résiliation"}.
          </p>
        </div>
      </div>

      <div className="order-first lg:order-last">
        <OrderSummary session={session} />
      </div>
    </form>
  );
}
