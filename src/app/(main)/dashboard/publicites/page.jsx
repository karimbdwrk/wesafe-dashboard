"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Megaphone, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CATEGORY } from "@/constants/categories";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import {
  AD_STATUS,
  adStatus,
  advertiserTypeLabel,
  appTarget,
  parisToday,
  parseAppRoute,
  parseCenterUrl,
} from "@/lib/home-ads";
import { getWithAuth, postWithAuth } from "@/lib/supabase/auth-fetch";

import {
  EmptyState,
  ListGroup,
  PageHeader,
  PageSkeleton,
  Segmented,
  Stat,
  StatusPill,
  Surface,
} from "../_components/space-ui";
import { AdSheet, AdVisual } from "./_components/ad-sheet";

/**
 * Encarts publicitaires de l'accueil candidat (super admin) : entreprises et
 * centres de formation, ciblage par zone et par métier, période de diffusion.
 * Le paiement se règle hors site et hors app. Données via /api/admin/ads.
 */

const shortDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const number = (n) => new Intl.NumberFormat("fr-FR").format(n ?? 0);
const percent = (clicks, impressions) =>
  impressions
    ? new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 }).format(clicks / impressions)
    : "—";

function targetingSummary(ad) {
  const zone =
    ad.geo_lat != null
      ? `${ad.geo_radius_km} km autour de ${ad.geo_label || "la ville choisie"}`
      : ad.department_codes?.length
        ? `${ad.department_codes.length > 4 ? `${ad.department_codes.length} départements` : ad.department_codes.join(", ")}`
        : "Toute la France";
  const jobs = ad.category_codes?.length
    ? ad.category_codes.map((c) => CATEGORY.find((x) => x.id === c)?.acronym ?? c).join(", ")
    : "tous métiers";
  return `${zone} · ${jobs}`;
}

function linkSummary(ad) {
  if (ad.link_type === "url") return parseCenterUrl(ad.link_url) ? "Page d'un centre de formation" : ad.link_url;
  if (ad.link_type === "app") return `App : ${appTarget(parseAppRoute(ad.app_route).target)?.label ?? ad.app_route}`;
  return "Sans lien";
}

export default function AdsPage() {
  const access = useAdminAccess();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("all");
  const [sheet, setSheet] = useState({ open: false, ad: null });
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const res = await getWithAuth("/api/admin/ads");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Chargement impossible.");
      return;
    }
    setError(null);
    setData(json);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = parisToday();
  const ads = data?.ads ?? [];
  const withStatus = useMemo(() => ads.map((a) => ({ ...a, status: adStatus(a, today) })), [ads, today]);
  const count = (s) => withStatus.filter((a) => a.status === s).length;
  const visible = filter === "all" ? withStatus : withStatus.filter((a) => a.status === filter);
  const totals = withStatus.reduce(
    (t, a) => ({ impressions: t.impressions + a.impressions, clicks: t.clicks + a.clicks }),
    { impressions: 0, clicks: 0 },
  );

  const toggle = async (ad, is_active) => {
    setBusyId(ad.id);
    try {
      const res = await postWithAuth("/api/admin/ads", { action: "toggle", id: ad.id, is_active });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Action impossible.");
      setData(json);
      toast.success(is_active ? "Publicité réactivée" : "Publicité suspendue");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-10">
        <PageHeader title="Publicités" />
        <Surface>
          <p className="text-muted-foreground text-sm">{error}</p>
        </Surface>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const canCreate = can(access, "ads", "update");
  const canToggle = can(access, "ads", "validate");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-10">
      <PageHeader
        title="Publicités"
        description="Encarts au format 4:3 affichés aux candidats sous « Bonjour », sur l'accueil de l'app (en carrousel s'il y en a plusieurs). Le paiement se règle directement avec l'annonceur."
        actions={
          canCreate && (
            <Button onClick={() => setSheet({ open: true, ad: null })}>
              <Plus className="size-4" aria-hidden="true" />
              Nouvelle publicité
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="En ligne" value={count("running")} />
        <Stat label="Programmées" value={count("scheduled")} />
        <Stat label="Affichages" value={number(totals.impressions)} detail="Comptes de démo exclus" />
        <Stat
          label="Clics"
          value={number(totals.clicks)}
          detail={`Taux de clic ${percent(totals.clicks, totals.impressions)}`}
        />
      </div>

      {ads.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="Aucune publicité"
          description="Créez un encart pour une entreprise ou un centre de formation, avec sa période et son ciblage."
          action={
            canCreate && (
              <Button onClick={() => setSheet({ open: true, ad: null })}>
                <Plus className="size-4" aria-hidden="true" />
                Nouvelle publicité
              </Button>
            )
          }
        />
      ) : (
        <>
          <Segmented
            label="Filtrer les publicités"
            value={filter}
            onChange={setFilter}
            options={[
              { key: "all", label: "Toutes", count: withStatus.length },
              { key: "running", label: "En ligne", count: count("running") },
              { key: "scheduled", label: "Programmées", count: count("scheduled") },
              { key: "paused", label: "Suspendues", count: count("paused") },
              { key: "ended", label: "Terminées", count: count("ended") },
            ]}
          />
          {visible.length === 0 ? (
            <p className="px-1 text-muted-foreground text-sm">Aucune publicité dans cette catégorie.</p>
          ) : (
            <ListGroup>
              {visible.map((ad) => (
                <li key={ad.id} className="flex items-center gap-4 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => setSheet({ open: true, ad })}
                    className="flex min-w-0 flex-1 items-center gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70"
                    aria-label={`Modifier la publicité ${ad.title}`}
                  >
                    <AdVisual src={ad.image_url} className="w-28 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-[0.9375rem]">{ad.title}</span>
                        <StatusPill map={AD_STATUS} status={ad.status} />
                      </span>
                      <span className="mt-0.5 block truncate text-muted-foreground text-sm">
                        {ad.advertiser_name} · {advertiserTypeLabel(ad.advertiser_type)} · du {shortDate(ad.starts_on)}{" "}
                        au {shortDate(ad.ends_on)}
                      </span>
                      <span className="mt-0.5 block truncate text-muted-foreground text-xs">
                        {targetingSummary(ad)} · {linkSummary(ad)}
                      </span>
                      <span className="mt-1 block text-muted-foreground text-xs tabular-nums">
                        {number(ad.impressions)} affichages · {number(ad.clicks)} clics ·{" "}
                        {percent(ad.clicks, ad.impressions)}
                      </span>
                    </span>
                  </button>
                  <Switch
                    checked={ad.is_active}
                    disabled={busyId === ad.id || !canToggle}
                    title={canToggle ? undefined : "Droit « Valider » sur les publicités requis"}
                    onCheckedChange={(on) => toggle(ad, on)}
                    aria-label={ad.is_active ? `Suspendre ${ad.title}` : `Réactiver ${ad.title}`}
                  />
                </li>
              ))}
            </ListGroup>
          )}
        </>
      )}

      <AdSheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        ad={sheet.ad}
        trainingCategories={data.trainingCategories ?? []}
        onSaved={setData}
      />
    </div>
  );
}
