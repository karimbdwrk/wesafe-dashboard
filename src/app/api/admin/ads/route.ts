import { NextResponse } from "next/server";

import { appTarget, extractUuid } from "@/lib/home-ads";
import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Encarts publicitaires de l'accueil candidat (super admin), table home_ads
 * (migration 20270111090000_home_ads de wesafe-app, aucune lecture directe
 * hors service role) :
 *   GET                                        → publicités + totaux d'affichages / clics + spécialités de formation
 *   POST { action: "save", ad }                → création (sans id) ou modification
 *   POST { action: "toggle", id, is_active }   → suspendre / reprendre
 *   POST { action: "delete", id }              → suppression (et du visuel)
 *   POST { action: "lookup", kind, ref }       → titre d'une offre / formation / d'un centre (lien ou id)
 */

const BUCKET = "home-ads";
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

type Row = Record<string, unknown>;

async function list() {
  const [ads, stats, categories] = await Promise.all([
    supabaseAdmin.from("home_ads").select("*").order("starts_on", { ascending: false }),
    supabaseAdmin.from("home_ad_daily_stats").select("ad_id, impressions, clicks"),
    supabaseAdmin.from("training_categories").select("code, label").order("label"),
  ]);
  if (ads.error) return fail("Chargement des publicités impossible.", 500);

  const totals = new Map<string, { impressions: number; clicks: number }>();
  for (const s of stats.data ?? []) {
    const t = totals.get(s.ad_id) ?? { impressions: 0, clicks: 0 };
    t.impressions += s.impressions;
    t.clicks += s.clicks;
    totals.set(s.ad_id, t);
  }
  return NextResponse.json({
    ads: (ads.data ?? []).map((a) => ({ ...a, ...(totals.get(a.id) ?? { impressions: 0, clicks: 0 }) })),
    trainingCategories: categories.data ?? [],
  });
}

export async function GET(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "ads", "read");
  if (denied) return denied;
  return list();
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const codes = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((c): c is string => typeof c === "string" && c.length <= 40))] : [];

/** Valide et normalise une publicité ; renvoie un message d'erreur ou la ligne à écrire. */
async function validate(ad: Row): Promise<string | Row> {
  const advertiser_name = text(ad.advertiser_name, 120);
  const title = text(ad.title, 120);
  if (!advertiser_name) return "Indiquez l'annonceur.";
  if (!title) return "Indiquez un titre (lu par les lecteurs d'écran).";
  if (typeof ad.image_url !== "string" || !ad.image_url) return "Ajoutez un visuel.";
  if (!isDate(ad.starts_on) || !isDate(ad.ends_on)) return "Choisissez les dates de début et de fin.";
  if (ad.ends_on < ad.starts_on) return "La date de fin doit suivre la date de début.";

  const advertiser_type = ["company", "center", "other"].includes(ad.advertiser_type as string)
    ? ad.advertiser_type
    : "company";

  // Lien
  const link_type = ["none", "url", "app"].includes(ad.link_type as string) ? (ad.link_type as string) : "none";
  let link_url: string | null = null;
  let app_route: string | null = null;
  if (link_type === "url") {
    link_url = text(ad.link_url, 500);
    try {
      const u = new URL(link_url);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    } catch {
      return "Lien web invalide (il doit commencer par https://).";
    }
  } else if (link_type === "app") {
    const target = appTarget(ad.app_target as string);
    if (!target) return "Choisissez la page de l'app à ouvrir.";
    if (target.param === "job" || target.param === "training") {
      const id = extractUuid(ad.app_value);
      if (!id) return "Collez le lien ou l'identifiant de la fiche à ouvrir.";
      const table = target.param === "job" ? "jobs" : "trainings";
      const { data } = await supabaseAdmin.from(table).select("id").eq("id", id).maybeSingle();
      if (!data) return target.param === "job" ? "Offre introuvable." : "Formation introuvable.";
      app_route = target.build(id);
    } else if (target.param === "category") {
      const code = text(ad.app_value, 40);
      if (!code) return "Choisissez la spécialité.";
      app_route = target.build(code);
    } else {
      app_route = target.build("");
    }
  }

  // Ciblage géographique : départements et / ou rayon autour d'un point
  const department_codes = codes(ad.department_codes);
  let geo_label: string | null = null;
  let geo_lat: number | null = null;
  let geo_lng: number | null = null;
  let geo_radius_km: number | null = null;
  if (ad.geo_lat != null && ad.geo_lng != null) {
    geo_lat = Number(ad.geo_lat);
    geo_lng = Number(ad.geo_lng);
    geo_radius_km = Math.round(Number(ad.geo_radius_km));
    geo_label = text(ad.geo_label, 120) || null;
    if (!Number.isFinite(geo_lat) || !Number.isFinite(geo_lng)) return "Ville de référence invalide.";
    if (!(geo_radius_km >= 1 && geo_radius_km <= 1000)) return "Le rayon doit être compris entre 1 et 1 000 km.";
  }

  return {
    advertiser_name,
    advertiser_type,
    title,
    image_url: ad.image_url,
    image_path: typeof ad.image_path === "string" ? ad.image_path : null,
    link_type,
    link_url,
    app_route,
    starts_on: ad.starts_on,
    ends_on: ad.ends_on,
    is_active: ad.is_active !== false,
    department_codes,
    geo_label,
    geo_lat,
    geo_lng,
    geo_radius_km,
    category_codes: codes(ad.category_codes),
    sort_order: Number.isFinite(Number(ad.sort_order)) ? Math.round(Number(ad.sort_order)) : 0,
    notes: text(ad.notes, 2000) || null,
  };
}

async function removeImage(path: unknown) {
  if (typeof path === "string" && path) await supabaseAdmin.storage.from(BUCKET).remove([path]);
}

/** Droit exigé par action : créer / modifier, activer / mettre en pause, supprimer, rechercher. */
const ADS_ACTION_RIGHT: Record<string, string> = {
  save: "update",
  toggle: "validate",
  delete: "delete",
  lookup: "read",
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Row;
  const denied = await forbidUnlessAdminCan(req, "ads", ADS_ACTION_RIGHT[String(body.action)] ?? "update");
  if (denied) return denied;

  const id = extractUuid(body.id);

  switch (body.action) {
    case "save": {
      const ad = (body.ad ?? {}) as Row;
      const row = await validate(ad);
      if (typeof row === "string") return fail(row);
      const adId = extractUuid(ad.id);
      if (adId) {
        const { data: before } = await supabaseAdmin.from("home_ads").select("image_path").eq("id", adId).maybeSingle();
        if (!before) return fail("Publicité introuvable.", 404);
        const { error } = await supabaseAdmin.from("home_ads").update(row).eq("id", adId);
        if (error) return fail("Enregistrement impossible.", 500);
        if (before.image_path && before.image_path !== row.image_path) await removeImage(before.image_path);
      } else {
        const { error } = await supabaseAdmin.from("home_ads").insert(row);
        if (error) return fail("Enregistrement impossible.", 500);
      }
      return list();
    }
    case "toggle": {
      if (!id) return fail("Publicité introuvable.", 404);
      const { error } = await supabaseAdmin
        .from("home_ads")
        .update({ is_active: body.is_active === true })
        .eq("id", id);
      if (error) return fail("Action impossible.", 500);
      return list();
    }
    case "delete": {
      if (!id) return fail("Publicité introuvable.", 404);
      const { data: before } = await supabaseAdmin.from("home_ads").select("image_path").eq("id", id).maybeSingle();
      const { error } = await supabaseAdmin.from("home_ads").delete().eq("id", id);
      if (error) return fail("Suppression impossible.", 500);
      await removeImage(before?.image_path);
      return list();
    }
    case "lookup": {
      const ref = extractUuid(body.ref);
      if (!ref) return fail("Lien ou identifiant non reconnu.");
      if (body.kind === "job") {
        const { data } = await supabaseAdmin
          .from("jobs")
          .select("id, title, status, companies(name)")
          .eq("id", ref)
          .maybeSingle();
        if (!data) return fail("Offre introuvable.", 404);
        const company = (data.companies as { name?: string } | null)?.name;
        return NextResponse.json({
          id: data.id,
          label: [data.title, company].filter(Boolean).join(" · "),
          warning:
            data.status === "published" ? null : "Cette offre n'est pas publiée : le candidat ne pourra pas l'ouvrir.",
        });
      }
      if (body.kind === "center") {
        const { data } = await supabaseAdmin
          .from("training_centers")
          .select("id, name, city, status")
          .eq("id", ref)
          .maybeSingle();
        if (!data) return fail("Centre introuvable.", 404);
        return NextResponse.json({
          id: data.id,
          label: [data.name, data.city].filter(Boolean).join(" - "),
          warning:
            data.status === "verified" ? null : "Ce centre n'est pas validé : sa page publique n'est pas accessible.",
        });
      }
      if (body.kind === "training") {
        const { data } = await supabaseAdmin
          .from("trainings")
          .select("id, title, status, training_centers(name)")
          .eq("id", ref)
          .maybeSingle();
        if (!data) return fail("Formation introuvable.", 404);
        const center = (data.training_centers as { name?: string } | null)?.name;
        return NextResponse.json({
          id: data.id,
          label: [data.title, center].filter(Boolean).join(" · "),
          warning:
            data.status === "published"
              ? null
              : "Cette formation n'est pas publiée : le candidat ne pourra pas l'ouvrir.",
        });
      }
      return fail("Type inconnu.");
    }
    default:
      return fail("Action inconnue.");
  }
}
