"use client";

import { useEffect, useState } from "react";

import { Gift, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { getWithAuth, postWithAuth } from "@/lib/supabase/auth-fetch";
import { cn } from "@/lib/utils";

import { Segmented } from "./space-ui";

/**
 * Gestes commerciaux (droit « Gestes commerciaux ») : bouton « Offrir » des
 * fiches entreprise et centre, via /api/admin/gifts.
 *   Entreprise : mois d'abonnement, crédits Last Minute, sponsoring, Last Minute sur une offre.
 *   Centre     : mois d'abonnement.
 * Les mois offerts passent par Stripe (essai gratuit sans carte) : voir src/lib/stripe/gifts.ts.
 */

const PLANS = {
  company: [
    { key: "standard_plus", label: "Standard+" },
    { key: "premium", label: "Premium" },
  ],
  center: [
    { key: "center_plus", label: "Plus" },
    { key: "center_premium", label: "Premium" },
  ],
};
const PLAN_LABEL = Object.fromEntries([...PLANS.company, ...PLANS.center].map((p) => [p.key, p.label]));
const MONTHS = [1, 2, 3, 6, 12];
const CREDITS = [1, 5, 10, 20];
const DURATIONS = [
  { key: "1w", label: "1 semaine" },
  { key: "2w", label: "2 semaines" },
  { key: "1m", label: "1 mois" },
];
const KINDS = [
  { key: "months", label: "Abonnement" },
  { key: "credits", label: "Crédits" },
  { key: "sponsorship", label: "Sponsoring" },
  { key: "lastminute", label: "Last Minute" },
];

const longDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function addMonths(months, from = new Date()) {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return d;
}

function Chips({ value, onChange, options, label }) {
  return (
    <fieldset aria-label={label} className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          disabled={o.disabled}
          onClick={() => onChange(o.key)}
          className={cn(
            "h-8 rounded-full border px-3 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 disabled:opacity-40",
            value === o.key
              ? "border-primary/40 bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

function JobSelect({ jobs, value, onChange }) {
  if (jobs.length === 0) {
    return <p className="text-muted-foreground text-sm">Aucune offre publiée éligible.</p>;
  }
  return (
    <select
      id="gift-job"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
    >
      <option value="">Choisir une offre…</option>
      {jobs.map((j) => (
        <option key={j.id} value={j.id}>
          {[j.title, j.city].filter(Boolean).join(" - ")}
        </option>
      ))}
    </select>
  );
}

/**
 * Bouton « Offrir » (masqué sans le droit). `onApplied(result)` reçoit la
 * réponse de la route (subscription_status, last_minute_credits…).
 */
export function GiftButton({ type, id, name, onApplied, className }) {
  const access = useAdminAccess();
  const [open, setOpen] = useState(false);
  if (!can(access, "gifts", "update")) return null;
  return (
    <>
      <Button size="sm" variant="outline" className={cn("rounded-full", className)} onClick={() => setOpen(true)}>
        <Gift className="mr-1.5 size-3.5" aria-hidden="true" />
        Offrir
      </Button>
      <GiftDialog open={open} onOpenChange={setOpen} type={type} id={id} name={name} onApplied={onApplied} />
    </>
  );
}

function GiftDialog({ open, onOpenChange, type, id, name, onApplied }) {
  const isCompany = type === "company";
  const [kind, setKind] = useState("months");
  const [info, setInfo] = useState(null); // { subscription, jobs } | { error }
  const [plan, setPlan] = useState(PLANS[type][0].key);
  const [months, setMonths] = useState(1);
  const [credits, setCredits] = useState("5");
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [jobId, setJobId] = useState("");
  const [duration, setDuration] = useState("1w");
  const [saving, setSaving] = useState(false);

  // État Stripe et offres publiées, relus à chaque ouverture
  useEffect(() => {
    if (!open) return;
    setKind("months");
    setInfo(null);
    setJobId("");
    setMonths(1);
    setCredits("5");
    setReason("");
    setExpiresAt("");
    setDuration("1w");
    getWithAuth(`/api/admin/gifts?type=${type}&id=${id}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Lecture impossible.");
        setInfo(data);
        setPlan(
          data.subscription?.plan && PLAN_LABEL[data.subscription.plan] ? data.subscription.plan : PLANS[type][0].key,
        );
      })
      .catch((e) => setInfo({ error: e.message }));
  }, [open, type, id]);

  const sub = info?.subscription ?? null;
  const jobs = info?.jobs ?? [];
  const lastMinuteJobs = jobs.filter((j) => !j.isLastMinute);
  const creditCount = Number(credits);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const expiryOk = !expiresAt || expiresAt >= tomorrow;

  const valid =
    !!info &&
    !info.error &&
    (kind === "months"
      ? !!plan
      : kind === "credits"
        ? Number.isInteger(creditCount) &&
          creditCount >= 1 &&
          creditCount <= 100 &&
          reason.trim().length > 0 &&
          expiryOk
        : !!jobId);

  const monthsUntil = sub ? addMonths(months, sub.ends_at) : addMonths(months);
  const summary =
    kind === "months"
      ? `Offrir ${months} mois ${PLAN_LABEL[plan] ?? ""}`
      : kind === "credits"
        ? `Offrir ${creditCount || 0} crédit${creditCount > 1 ? "s" : ""}`
        : kind === "sponsorship"
          ? "Offrir le sponsoring"
          : "Offrir le Last Minute";

  async function submit(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    const body =
      kind === "months"
        ? { action: "months", type, id, plan, months }
        : kind === "credits"
          ? {
              action: "credits",
              id,
              amount: creditCount,
              reason: reason.trim(),
              // Fin de la journée choisie (heure locale de l'admin)
              expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null,
            }
          : kind === "sponsorship"
            ? { action: "sponsorship", id, jobId, duration }
            : { action: "lastminute", id, jobId };
    try {
      const res = await postWithAuth("/api/admin/gifts", body);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Le cadeau n'a pas pu être appliqué.");
      toast.success(`Offert à ${name || "ce compte"} : ${data.label}`);
      onApplied?.(data);
      onOpenChange(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Offrir à {name || (isCompany ? "l'entreprise" : "le centre")}</DialogTitle>
            <DialogDescription>Geste commercial gratuit, journalisé à 0 € dans Finance.</DialogDescription>
          </DialogHeader>

          {isCompany && <Segmented label="Type de cadeau" value={kind} onChange={setKind} options={KINDS} />}

          {!info ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Lecture de l&apos;abonnement…
            </div>
          ) : info.error ? (
            <p className="rounded-xl bg-red-500/8 px-4 py-3 text-red-700 text-sm dark:text-red-300">{info.error}</p>
          ) : kind === "months" ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label>Formule</Label>
                <Chips
                  label="Formule"
                  value={plan}
                  onChange={setPlan}
                  options={PLANS[type].map((p) => ({ ...p, disabled: !!sub && sub.plan !== p.key }))}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Durée</Label>
                <Chips
                  label="Durée"
                  value={months}
                  onChange={setMonths}
                  options={MONTHS.map((m) => ({ key: m, label: `${m} mois` }))}
                />
              </div>
              <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm leading-relaxed">
                {sub ? (
                  <>
                    Abonnement {PLAN_LABEL[sub.plan]} en cours{sub.status === "trialing" ? " (période gratuite)" : ""}{" "}
                    jusqu&apos;au {longDate(sub.ends_at)}. La prochaine échéance passe au{" "}
                    <strong>{longDate(monthsUntil)}</strong>, sans prélèvement d&apos;ici là.
                  </>
                ) : (
                  <>
                    Abonnement {PLAN_LABEL[plan]} gratuit jusqu&apos;au <strong>{longDate(monthsUntil)}</strong>, sans
                    carte. À cette date, il s&apos;arrête de lui-même, sauf si le client a ajouté une carte dans « Gérer
                    mon abonnement » : il continue alors en payant.
                  </>
                )}
              </p>
            </div>
          ) : kind === "credits" ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="gift-credits">Crédits Last Minute</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Chips
                  label="Nombre de crédits"
                  value={creditCount}
                  onChange={(v) => setCredits(String(v))}
                  options={CREDITS.map((c) => ({ key: c, label: String(c) }))}
                />
                <Input
                  id="gift-credits"
                  type="number"
                  min={1}
                  max={100}
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  className="h-8 w-24"
                />
              </div>
              <p className="text-muted-foreground text-xs">Ajoutés au solde actuel (100 au maximum par envoi).</p>
              <Label htmlFor="gift-reason" className="mt-2">
                Motif
              </Label>
              <Textarea
                id="gift-reason"
                value={reason}
                maxLength={300}
                rows={2}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex. : geste commercial après un incident"
              />
              <p className="text-muted-foreground text-xs">
                Gardé dans le registre des crédits, consultable par l&apos;entreprise.
              </p>
              <Label htmlFor="gift-expires" className="mt-2">
                Valables jusqu&apos;au (facultatif)
              </Label>
              <Input
                id="gift-expires"
                type="date"
                min={tomorrow}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="h-9 w-44"
                aria-invalid={!expiryOk}
              />
              <p className="text-muted-foreground text-xs">
                Sans date, les crédits restent valables. L&apos;entreprise reçoit une notification et un e-mail.
              </p>
            </div>
          ) : kind === "sponsorship" ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="gift-job">Offre</Label>
                <JobSelect jobs={jobs} value={jobId} onChange={setJobId} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Durée</Label>
                <Chips label="Durée du sponsoring" value={duration} onChange={setDuration} options={DURATIONS} />
                <p className="text-muted-foreground text-xs">Un sponsoring en cours est prolongé d&apos;autant.</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="gift-job">Offre</Label>
              <JobSelect jobs={lastMinuteJobs} value={jobId} onChange={setJobId} />
              <p className="text-muted-foreground text-xs">Badge Last Minute posé sans consommer de crédit.</p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Gift className="size-4" aria-hidden="true" />
              )}
              {summary}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
