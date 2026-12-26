"use client";

import { useCallback, useEffect, useState } from "react";

import { Apple, ExternalLink, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { APPSTORE_URL, PLAYSTORE_URL } from "@/lib/app-links";
import { supabase } from "@/lib/supabase/supabaseClient";

import { PageHeader, PageSkeleton, Surface } from "../_components/space-ui";

/**
 * Version de l'app sur les stores (super admin) : table app_release_config
 * (migration 20270203090000 de wesafe-app). L'app compare la version installée :
 * - inférieure à « Dernière version » → popup « Nouvelle version disponible »,
 *   repoussable (« Plus tard », une fois par version) ;
 * - inférieure à « Version minimale » → popup obligatoire, sans « Plus tard ».
 * Lecture publique, écriture réservée aux super admins (RLS).
 */

const PLATFORMS = [
  { key: "ios", label: "iPhone (App Store)", icon: Apple, store: APPSTORE_URL, storeLabel: "Voir sur l'App Store" },
  {
    key: "android",
    label: "Android (Google Play)",
    icon: Smartphone,
    store: PLAYSTORE_URL,
    storeLabel: "Voir sur Google Play",
  },
];

const VERSION_RE = /^\d+(\.\d+){0,3}$/;
const MESSAGE_MAX = 500;

const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

/** -1 si a < b, 0 si égales, 1 si a > b (même règle que l'app). */
function compareVersions(a, b) {
  const pa = String(a)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

const toForm = (row) => ({
  latest_version: row?.latest_version ?? "",
  min_version: row?.min_version ?? "",
  message: row?.message ?? "",
});

function PlatformCard({ platform, row, onSaved }) {
  const [form, setForm] = useState(() => toForm(row));
  const [saving, setSaving] = useState(false);
  const Icon = platform.icon;

  useEffect(() => setForm(toForm(row)), [row]);

  const latest = form.latest_version.trim();
  const min = form.min_version.trim();
  const errors = {
    latest: latest && !VERSION_RE.test(latest) ? "Format attendu : 2.1.6" : null,
    min:
      min && !VERSION_RE.test(min)
        ? "Format attendu : 2.1.6"
        : min && !latest
          ? "Renseignez aussi la dernière version."
          : min && latest && VERSION_RE.test(latest) && compareVersions(min, latest) > 0
            ? "Ne peut pas dépasser la dernière version."
            : null,
  };
  const dirty =
    latest !== (row?.latest_version ?? "") ||
    min !== (row?.min_version ?? "") ||
    form.message.trim() !== (row?.message ?? "");

  const save = async (e) => {
    e.preventDefault();
    if (errors.latest || errors.min) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("app_release_config")
      .update({ latest_version: latest || null, min_version: min || null, message: form.message.trim() || null })
      .eq("platform", platform.key)
      .select()
      .single();
    setSaving(false);
    if (error) {
      toast.error("Enregistrement impossible", { description: error.message });
      return;
    }
    toast.success(`${platform.label} : réglage enregistré`);
    onSaved(data);
  };

  return (
    <Surface>
      <form onSubmit={save} className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{platform.label}</p>
              <p className="mt-0.5 text-muted-foreground text-sm">
                {row?.updated_at ? `Modifié le ${dateTime(row.updated_at)}` : "Jamais modifié"}
              </p>
            </div>
          </div>
          <a
            href={platform.store}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
          >
            {platform.storeLabel}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${platform.key}-latest`}>Dernière version</Label>
            <Input
              id={`${platform.key}-latest`}
              inputMode="decimal"
              placeholder="2.1.6"
              value={form.latest_version}
              onChange={(e) => setForm((f) => ({ ...f, latest_version: e.target.value }))}
              aria-invalid={!!errors.latest}
            />
            <p className={errors.latest ? "text-destructive text-xs" : "text-muted-foreground text-xs"}>
              {errors.latest ?? "Popup « Nouvelle version disponible » en dessous. Vide : aucune popup."}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${platform.key}-min`}>Version minimale (facultatif)</Label>
            <Input
              id={`${platform.key}-min`}
              inputMode="decimal"
              placeholder="Aucune"
              value={form.min_version}
              onChange={(e) => setForm((f) => ({ ...f, min_version: e.target.value }))}
              aria-invalid={!!errors.min}
            />
            <p className={errors.min ? "text-destructive text-xs" : "text-muted-foreground text-xs"}>
              {errors.min ?? "Mise à jour obligatoire en dessous (popup sans « Plus tard »)."}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${platform.key}-message`}>Message (facultatif)</Label>
          <Textarea
            id={`${platform.key}-message`}
            rows={3}
            maxLength={MESSAGE_MAX}
            placeholder="Ex. : Vos documents sensibles sont désormais protégés par Face ID."
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          />
          <p className="text-muted-foreground text-xs">
            Affiché sous « La version … est disponible ». {form.message.length}/{MESSAGE_MAX}
          </p>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={!dirty || saving || !!errors.latest || !!errors.min}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Enregistrer
          </Button>
        </div>
      </form>
    </Surface>
  );
}

export default function AppVersionPage() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from("app_release_config").select("*");
    if (err) {
      setError("Impossible de charger les versions. La migration 20270203090000 est-elle appliquée ?");
      return;
    }
    setRows(Object.fromEntries((data ?? []).map((r) => [r.platform, r])));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-10">
      <PageHeader
        title="Version de l'app"
        description="Une fois une nouvelle version validée par Apple ou Google, indiquez-la ici : l'app propose la mise à jour aux utilisateurs qui ont une version plus ancienne, avec un bouton vers le store."
      />
      {error ? (
        <Surface>
          <p className="text-muted-foreground text-sm">{error}</p>
        </Surface>
      ) : !rows ? (
        <PageSkeleton />
      ) : (
        PLATFORMS.map((p) => (
          <PlatformCard
            key={p.key}
            platform={p}
            row={rows[p.key]}
            onSaved={(row) => setRows((r) => ({ ...r, [p.key]: row }))}
          />
        ))
      )}
    </div>
  );
}
