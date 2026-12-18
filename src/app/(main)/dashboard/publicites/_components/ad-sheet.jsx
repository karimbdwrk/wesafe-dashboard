"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Briefcase,
  Building2,
  Check,
  GraduationCap,
  ImagePlus,
  Loader2,
  MapPin,
  School,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY } from "@/constants/categories";
import { departements } from "@/constants/departements";
import { regions } from "@/constants/regions";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import {
  ADVERTISER_TYPES,
  APP_TARGETS,
  appTarget,
  centerPageUrl,
  parisToday,
  parseAppRoute,
  parseCenterUrl,
} from "@/lib/home-ads";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { SearchField, Segmented, ToggleChip } from "../../_components/space-ui";

/** Format attendu du visuel (4:3), toléré à ±4 %. */
const RATIO = 4 / 3;
const RATIO_TOLERANCE = 0.04;
const RADIUS_PRESETS = [10, 25, 50, 100];
const DURATION_PRESETS = [
  { label: "1 semaine", days: 6 },
  { label: "1 mois", days: 29 },
  { label: "3 mois", days: 89 },
];
const JOB_CATEGORIES = CATEGORY.filter((c) => c.id && c.acronym);

const addDays = (iso, days) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const emptyForm = () => {
  const today = parisToday();
  return {
    id: null,
    advertiser_name: "",
    advertiser_type: "company",
    advertiser_ref: "", // fiche choisie dans la liste (non enregistrée : seul le nom l'est)
    title: "",
    image_url: "",
    image_path: null,
    link_type: "none",
    link_url: "",
    app_target: "jobs",
    app_value: "",
    center_id: "",
    starts_on: today,
    ends_on: addDays(today, 29),
    is_active: true,
    zone: "france",
    department_codes: [],
    geo_label: "",
    geo_lat: null,
    geo_lng: null,
    geo_radius_km: 25,
    category_codes: [],
    sort_order: 0,
    notes: "",
  };
};

const formFromAd = (ad) => {
  const { target, value } = parseAppRoute(ad.app_route);
  const centerId = ad.link_type === "url" ? parseCenterUrl(ad.link_url) : null;
  return {
    ...emptyForm(),
    ...ad,
    // Lien vers la page d'un centre : présenté comme le choix « Centre de formation »
    link_type: centerId ? "center" : ad.link_type,
    center_id: centerId ?? "",
    link_url: ad.link_url ?? "",
    app_target: target,
    app_value: value,
    zone: ad.geo_lat != null ? "radius" : ad.department_codes?.length ? "departments" : "france",
    geo_label: ad.geo_label ?? "",
    geo_radius_km: ad.geo_radius_km ?? 25,
    notes: ad.notes ?? "",
  };
};

/** Envoi du visuel (multipart, JWT de la session). */
async function uploadImage(file) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const body = new FormData();
  body.append("file", file);
  const res = await fetch("/api/admin/ads/image", {
    method: "POST",
    headers: session ? { Authorization: `Bearer ${session.access_token}` } : {},
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Envoi du visuel impossible.");
  return json;
}

/** Dimensions réelles d'une image locale. */
const imageSize = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });

function Field({ label, htmlFor, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs leading-relaxed">{hint}</p>}
    </div>
  );
}

function Section({ title, description, children }) {
  return (
    <section className="flex flex-col gap-4 border-border/60 border-t px-6 py-5 first:border-t-0">
      <div>
        <h3 className="font-semibold text-[0.9375rem] tracking-[-0.01em]">{title}</h3>
        {description && <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Visuel 4:3 tel qu'affiché dans l'app, avec la mention « Publicité ». */
export function AdVisual({ src, advertiser, className }) {
  return (
    <div className={cn("relative aspect-[4/3] overflow-hidden rounded-xl bg-muted", className)}>
      {src ? (
        // biome-ignore lint/performance/noImgElement: visuel distant hébergé sur Supabase Storage
        <img src={src} alt="" className="size-full object-cover" />
      ) : null}
      {src && advertiser ? (
        <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 font-medium text-[0.6875rem] text-white backdrop-blur-sm">
          Publicité · {advertiser}
        </span>
      ) : null}
    </div>
  );
}

const placeOf = (r) => (r.city ? `${r.city}${r.department_code ? ` (${r.department_code})` : ""}` : null);

/**
 * Fiches qu'une publicité peut ouvrir, choisies dans une liste « Titre - Lieu -
 * Entreprise / Centre » : seulement ce qui est publié (la RLS garde les fiches de
 * démo invisibles).
 */
const PICKERS = {
  job: {
    noun: "offre",
    state: "publiée",
    icon: Briefcase,
    placeholder: "Titre, ville ou entreprise",
    label: (j) => [j.title, placeOf(j), j.companies?.name].filter(Boolean).join(" - "),
    load: () =>
      supabase
        .from("jobs")
        .select("id, title, city, department_code, created_at, companies(name)")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(1000),
  },
  center: {
    noun: "centre",
    masculine: true,
    state: "validé",
    icon: School,
    placeholder: "Nom, ville ou département",
    label: (c) => [c.name, placeOf(c)].filter(Boolean).join(" - "),
    load: () =>
      supabase
        .from("training_centers")
        .select("id, name, city, department_code")
        .eq("status", "verified")
        .order("name")
        .limit(1000),
  },
  training: {
    noun: "formation",
    state: "publiée",
    icon: GraduationCap,
    placeholder: "Titre, ville ou centre",
    label: (t) =>
      [t.title, t.location_type === "remote" ? "À distance" : placeOf(t), t.training_centers?.name]
        .filter(Boolean)
        .join(" - "),
    load: () =>
      supabase
        .from("trainings")
        .select("id, title, city, department_code, location_type, published_at, training_centers(name)")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(1000),
  },
  // Annonceurs : comptes inscrits (hors supprimés) ; seul le nom est enregistré
  company: {
    noun: "entreprise",
    state: "inscrite",
    noLookup: true,
    icon: Building2,
    placeholder: "Nom ou ville",
    label: (c) => [c.name, c.city].filter(Boolean).join(" - "),
    load: () =>
      supabase
        .from("companies")
        .select("id, name, city")
        .or("company_status.is.null,company_status.neq.deleted")
        .order("name")
        .limit(2000),
  },
  advertiser_center: {
    noun: "centre",
    masculine: true,
    state: "inscrit",
    noLookup: true,
    icon: School,
    placeholder: "Nom, ville ou département",
    label: (c) => [c.name, placeOf(c)].filter(Boolean).join(" - "),
    load: () =>
      supabase
        .from("training_centers")
        .select("id, name, city, department_code")
        .neq("status", "deleted")
        .order("name")
        .limit(2000),
  },
};

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const normalize = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Choix d'une offre ou d'une formation publiée, avec recherche (titre, lieu, entreprise ou centre). */
/**
 * `initialMatch(row)` : retrouve la fiche d'une valeur enregistrée sans identifiant
 * (nom d'annonceur) ; `currentText` s'affiche si rien ne correspond.
 */
function RecordPicker({ kind, value, onChange, initialMatch, currentText }) {
  const { noun, masculine, state, noLookup, icon: Icon, placeholder, label, load } = PICKERS[kind];
  const e = masculine ? "" : "e"; // accord : « aucun centre », « aucune offre »
  const [rows, setRows] = useState(null);
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(!value && !currentText);
  const [fallback, setFallback] = useState(null); // fiche enregistrée mais plus publiée

  useEffect(() => {
    let active = true;
    setRows(null);
    load().then(({ data, error }) => {
      if (!active) return;
      if (error) toast.error(`Impossible de charger les ${noun}s.`);
      setRows(data ?? []);
    });
    return () => {
      active = false;
    };
  }, [load, noun]);

  const selected = rows?.find((r) => r.id === value) ?? null;

  // Valeur enregistrée par son nom : sélection retrouvée une fois la liste chargée
  const matched = useRef(false);
  useEffect(() => {
    if (matched.current || !rows || value || !initialMatch) return;
    matched.current = true;
    const row = rows.find(initialMatch);
    if (row) onChange(row.id, row);
  }, [rows, value, initialMatch, onChange]);

  // Fiche enregistrée absente de la liste (archivée, brouillon…) : titre lu à part
  useEffect(() => {
    if (noLookup || !value || !rows || selected) return setFallback(null);
    let active = true;
    postWithAuth("/api/admin/ads", { action: "lookup", kind, ref: value })
      .then((res) => res.json().catch(() => ({})))
      .then((json) => active && setFallback(json));
    return () => {
      active = false;
    };
  }, [value, rows, selected, kind, noLookup]);

  const results = useMemo(() => {
    if (!rows) return [];
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      const hay = normalize(label(r));
      return words.every((w) => hay.includes(w));
    });
  }, [rows, query, label]);

  if ((value || currentText) && !picking) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2.5">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-sm">
          {selected ? (
            <p className="truncate">{label(selected)}</p>
          ) : noLookup && rows ? (
            <>
              <p className="truncate">{currentText || `${capitalize(noun)} introuvable`}</p>
              <p className="text-muted-foreground text-xs">Absent de la liste : choisissez-le de nouveau.</p>
            </>
          ) : fallback ? (
            <>
              <p className="truncate">{fallback.label ?? `${capitalize(noun)} introuvable`}</p>
              {(fallback.warning || fallback.error) && (
                <p className="text-amber-700 text-xs dark:text-amber-400">{fallback.warning ?? fallback.error}</p>
              )}
            </>
          ) : (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
          )}
        </div>
        <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => setPicking(true)}>
          Changer
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <SearchField value={query} onChange={setQuery} placeholder={placeholder} />
      <div className="max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-border/60">
        {rows === null ? (
          <div className="flex justify-center p-4">
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
          </div>
        ) : results.length === 0 ? (
          <p className="p-4 text-center text-muted-foreground text-sm">
            {rows.length ? `Aucun${e} ${noun} ne correspond.` : `Aucun${e} ${noun} ${state}.`}
          </p>
        ) : (
          <ul aria-label={`${capitalize(noun)}s ${state}s`}>
            {results.slice(0, 100).map((r) => (
              <li key={r.id} className="border-border/60 border-t first:border-t-0">
                <button
                  type="button"
                  aria-pressed={r.id === value}
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/60 active:bg-muted",
                    r.id === value && "bg-primary/5",
                  )}
                  onClick={() => {
                    onChange(r.id, r);
                    setPicking(false);
                    setQuery("");
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{label(r)}</span>
                  {r.id === value && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {rows && results.length > 100
            ? `100 premi${masculine ? "ers" : "ères"} ${noun}s sur ${results.length} : affinez la recherche.`
            : rows
              ? `${results.length} ${noun}${results.length > 1 ? "s" : ""} ${state}${results.length > 1 ? "s" : ""}`
              : ""}
        </p>
        {(value || currentText) && (
          <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => setPicking(false)}>
            Annuler
          </Button>
        )}
      </div>
    </div>
  );
}

/** Recherche de commune (geo.api.gouv.fr) pour le ciblage par rayon. */
function CitySearch({ onPick }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const seq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&fields=nom,codesPostaux,centre&boost=population&limit=6`,
        );
        const json = await res.json();
        if (n === seq.current) setResults(Array.isArray(json) ? json.filter((c) => c.centre) : []);
      } catch {
        if (n === seq.current) setResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="flex flex-col gap-2">
      <SearchField value={query} onChange={setQuery} placeholder="Rechercher une ville" />
      {results.length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-border/60">
          {results.map((c) => (
            <li key={c.code ?? c.nom} className="border-border/60 border-t first:border-t-0">
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/60 active:bg-muted"
                onClick={() => {
                  const [lng, lat] = c.centre.coordinates;
                  onPick({ label: `${c.nom} (${c.codesPostaux?.[0] ?? ""})`, lat, lng });
                  setQuery("");
                  setResults([]);
                }}
              >
                <MapPin className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {c.nom}
                <span className="text-muted-foreground">{c.codesPostaux?.[0]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Choix des départements : recherche, ajout d'une région entière, puces retirables. */
function DepartmentPicker({ value, onChange }) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const selected = new Set(value);
    const q = query.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (!q) return [];
    return departements
      .filter(
        (d) =>
          !selected.has(d.code) &&
          (d.code.toLowerCase().startsWith(q) || d.nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)),
      )
      .slice(0, 8);
  }, [query, value]);
  const nameOf = (code) => departements.find((d) => d.code === code)?.nom ?? code;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField value={query} onChange={setQuery} placeholder="Département (nom ou numéro)" className="flex-1" />
        <NativeSelect
          value=""
          aria-label="Ajouter une région"
          onChange={(e) => {
            const codes = departements.filter((d) => d.codeRegion === e.target.value).map((d) => d.code);
            onChange([...new Set([...value, ...codes])]);
          }}
        >
          <option value="">Ajouter une région…</option>
          {regions.map((r) => (
            <option key={r.code} value={r.code}>
              {r.nom}
            </option>
          ))}
        </NativeSelect>
      </div>
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {matches.map((d) => (
            <ToggleChip
              key={d.code}
              pressed={false}
              onToggle={() => {
                onChange([...value, d.code]);
                setQuery("");
              }}
            >
              {d.code} · {d.nom}
            </ToggleChip>
          ))}
        </div>
      )}
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((code) => (
            <span
              key={code}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pr-1 pl-2.5 font-medium text-primary text-xs"
            >
              {code} · {nameOf(code)}
              <button
                type="button"
                onClick={() => onChange(value.filter((c) => c !== code))}
                className="flex size-5 items-center justify-center rounded-full hover:bg-primary/15"
                aria-label={`Retirer ${nameOf(code)}`}
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => onChange([])}
            className="px-2 text-muted-foreground text-xs underline-offset-2 hover:underline"
          >
            Tout retirer
          </button>
        </div>
      ) : (
        <p className="text-muted-foreground text-xs">Aucun département choisi.</p>
      )}
    </div>
  );
}

/**
 * Création / modification d'une publicité. `ad` null = nouvelle publicité.
 * `onSaved(json)` reçoit la liste à jour renvoyée par l'API.
 */
export function AdSheet({ open, onOpenChange, ad, trainingCategories, onSaved }) {
  const access = useAdminAccess();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [ratioWarning, setRatioWarning] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setForm(ad ? formFromAd(ad) : emptyForm());
    setRatioWarning(null);
  }, [open, ad]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  // Annonceur choisi dans la liste : seul son nom est enregistré
  const pickAdvertiser = useCallback(
    (id, row) => setForm((f) => ({ ...f, advertiser_ref: id, advertiser_name: row?.name ?? "" })),
    [],
  );
  const advertiserName = normalize(form.advertiser_name);
  const advertiserMatch = useCallback((row) => normalize(row.name) === advertiserName, [advertiserName]);
  const target = appTarget(form.app_target);

  const pickFile = async (file) => {
    if (!file) return;
    const size = await imageSize(file);
    setRatioWarning(
      size && Math.abs(size.width / size.height / RATIO - 1) > RATIO_TOLERANCE
        ? `Ce visuel fait ${size.width} × ${size.height} px : il sera recadré au format 4:3 dans l'app.`
        : null,
    );
    setUploading(true);
    try {
      const { url, path } = await uploadImage(file);
      set({ image_url: url, image_path: path });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.link_type === "center" && !form.center_id) {
        throw new Error("Choisissez le centre de formation à ouvrir.");
      }
      const payload = {
        ...form,
        // Centre : lien web vers sa page publique sur le site
        ...(form.link_type === "center" ? { link_type: "url", link_url: centerPageUrl(form.center_id) } : {}),
        department_codes: form.zone === "departments" ? form.department_codes : [],
        geo_lat: form.zone === "radius" ? form.geo_lat : null,
        geo_lng: form.zone === "radius" ? form.geo_lng : null,
        geo_radius_km: form.zone === "radius" ? form.geo_radius_km : null,
        geo_label: form.zone === "radius" ? form.geo_label : null,
      };
      if (form.zone === "departments" && payload.department_codes.length === 0) {
        throw new Error("Choisissez au moins un département, ou ciblez toute la France.");
      }
      if (form.zone === "radius" && payload.geo_lat == null) {
        throw new Error("Choisissez la ville autour de laquelle diffuser.");
      }
      const res = await postWithAuth("/api/admin/ads", { action: "save", ad: payload });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      toast.success(form.id ? "Publicité mise à jour" : "Publicité créée");
      onSaved(json);
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const res = await postWithAuth("/api/admin/ads", { action: "delete", id: form.id });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json.error || "Suppression impossible.");
      return;
    }
    toast.success("Publicité supprimée");
    onSaved(json);
    setConfirmDelete(false);
    onOpenChange(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <SheetHeader className="shrink-0 border-border/60 border-b px-6 pt-5 pb-4">
            <SheetTitle>{form.id ? "Modifier la publicité" : "Nouvelle publicité"}</SheetTitle>
            <SheetDescription>
              Affichée aux candidats sous « Bonjour », sur l'accueil de l'app. Paiement réglé directement avec
              l'annonceur.
            </SheetDescription>
          </SheetHeader>

          <form id="ad-form" onSubmit={submit} className="min-h-0 flex-1 overflow-y-auto">
            <Section
              title="Visuel"
              description="Format 4:3, idéalement 1200 × 900 px. JPEG, PNG ou WebP, 5 Mo au plus."
            >
              <AdVisual src={form.image_url} advertiser={form.advertiser_name} />
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="size-4" aria-hidden="true" />
                  )}
                  {form.image_url ? "Remplacer le visuel" : "Choisir un visuel"}
                </Button>
              </div>
              {ratioWarning && <p className="text-amber-700 text-xs dark:text-amber-400">{ratioWarning}</p>}
            </Section>

            <Section title="Annonceur">
              <Field label="Type" htmlFor="ad-advertiser-type">
                <NativeSelect
                  id="ad-advertiser-type"
                  value={form.advertiser_type}
                  onChange={(e) => set({ advertiser_type: e.target.value, advertiser_ref: "", advertiser_name: "" })}
                >
                  {ADVERTISER_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {form.advertiser_type === "other" ? (
                <Field label="Nom" htmlFor="ad-advertiser">
                  <Input
                    id="ad-advertiser"
                    value={form.advertiser_name}
                    onChange={(e) => set({ advertiser_name: e.target.value })}
                    maxLength={120}
                    placeholder="Nom de l'annonceur"
                  />
                </Field>
              ) : (
                <Field label={form.advertiser_type === "center" ? "Centre de formation" : "Entreprise"}>
                  <RecordPicker
                    key={`advertiser-${form.advertiser_type}-${form.id ?? "new"}`}
                    kind={form.advertiser_type === "center" ? "advertiser_center" : "company"}
                    value={form.advertiser_ref}
                    currentText={form.advertiser_name}
                    initialMatch={form.advertiser_name ? advertiserMatch : undefined}
                    onChange={pickAdvertiser}
                  />
                </Field>
              )}
              <Field
                label="Titre"
                htmlFor="ad-title"
                hint="Décrit la publicité pour les lecteurs d'écran (VoiceOver, TalkBack) et dans cette liste."
              >
                <Input
                  id="ad-title"
                  value={form.title}
                  onChange={(e) => set({ title: e.target.value })}
                  maxLength={120}
                  placeholder="Recrutement d'agents SSIAP à Paris"
                />
              </Field>
              <Field label="Notes internes" htmlFor="ad-notes" hint="Jamais affichées : tarif, contact, facture…">
                <Textarea
                  id="ad-notes"
                  value={form.notes}
                  onChange={(e) => set({ notes: e.target.value })}
                  rows={2}
                  maxLength={2000}
                />
              </Field>
            </Section>

            <Section title="Au toucher">
              <Segmented
                label="Action au toucher"
                value={form.link_type}
                onChange={(v) => set({ link_type: v })}
                options={[
                  { key: "none", label: "Rien" },
                  { key: "url", label: "Lien web" },
                  { key: "app", label: "Page de l'app" },
                  { key: "center", label: "Centre de formation" },
                ]}
              />
              {form.link_type === "center" && (
                <Field
                  label="Centre"
                  hint="Ouvre la page publique du centre sur wesafeapp.fr (formations, coordonnées). Seuls les centres validés y ont une page."
                >
                  <RecordPicker
                    key="center"
                    kind="center"
                    value={form.center_id}
                    onChange={(id) => set({ center_id: id })}
                  />
                </Field>
              )}
              {form.link_type === "url" && (
                <Field label="Adresse" htmlFor="ad-url">
                  <Input
                    id="ad-url"
                    type="url"
                    value={form.link_url}
                    onChange={(e) => set({ link_url: e.target.value })}
                    placeholder="https://"
                  />
                </Field>
              )}
              {form.link_type === "app" && (
                <>
                  <Field label="Page" htmlFor="ad-app-target">
                    <NativeSelect
                      id="ad-app-target"
                      value={form.app_target}
                      onChange={(e) => {
                        set({ app_target: e.target.value, app_value: "" });
                      }}
                    >
                      {APP_TARGETS.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  {target?.param === "job" && (
                    <Field label="Offre">
                      <RecordPicker
                        key="job"
                        kind="job"
                        value={form.app_value}
                        onChange={(id) => set({ app_value: id })}
                      />
                    </Field>
                  )}
                  {target?.param === "training" && (
                    <Field label="Formation">
                      <RecordPicker
                        key="training"
                        kind="training"
                        value={form.app_value}
                        onChange={(id) => set({ app_value: id })}
                      />
                    </Field>
                  )}
                  {target?.param === "category" && (
                    <Field label="Spécialité" htmlFor="ad-app-category">
                      <NativeSelect
                        id="ad-app-category"
                        value={form.app_value}
                        onChange={(e) => set({ app_value: e.target.value })}
                      >
                        <option value="">Choisir…</option>
                        {trainingCategories.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                  )}
                </>
              )}
            </Section>

            <Section title="Période" description="Dates incluses, heure de Paris.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Début" htmlFor="ad-start">
                  <Input
                    id="ad-start"
                    type="date"
                    value={form.starts_on}
                    onChange={(e) => set({ starts_on: e.target.value })}
                  />
                </Field>
                <Field label="Fin" htmlFor="ad-end">
                  <Input
                    id="ad-end"
                    type="date"
                    value={form.ends_on}
                    min={form.starts_on}
                    onChange={(e) => set({ ends_on: e.target.value })}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2">
                {DURATION_PRESETS.map((p) => (
                  <ToggleChip
                    key={p.label}
                    pressed={form.starts_on && form.ends_on === addDays(form.starts_on, p.days)}
                    onToggle={() => form.starts_on && set({ ends_on: addDays(form.starts_on, p.days) })}
                  >
                    {p.label}
                  </ToggleChip>
                ))}
              </div>
            </Section>

            <Section
              title="Ciblage"
              description="Les candidats sans ville ou sans métier renseigné ne voient que les publicités non ciblées."
            >
              <Segmented
                label="Zone de diffusion"
                value={form.zone}
                onChange={(v) => set({ zone: v })}
                options={[
                  { key: "france", label: "Toute la France" },
                  { key: "departments", label: "Départements" },
                  { key: "radius", label: "Autour d'une ville" },
                ]}
              />
              {form.zone === "departments" && (
                <DepartmentPicker
                  value={form.department_codes}
                  onChange={(department_codes) => set({ department_codes })}
                />
              )}
              {form.zone === "radius" && (
                <div className="flex flex-col gap-3">
                  {form.geo_lat != null ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3 py-2">
                      <span className="flex items-center gap-2 text-sm">
                        <MapPin className="size-4 text-primary" aria-hidden="true" />
                        {form.geo_label || "Ville choisie"}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => set({ geo_lat: null, geo_lng: null, geo_label: "" })}
                      >
                        Changer
                      </Button>
                    </div>
                  ) : (
                    <CitySearch
                      onPick={({ label, lat, lng }) => set({ geo_label: label, geo_lat: lat, geo_lng: lng })}
                    />
                  )}
                  <Field label="Rayon" htmlFor="ad-radius">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-28">
                        <Input
                          id="ad-radius"
                          type="number"
                          min={1}
                          max={1000}
                          value={form.geo_radius_km}
                          onChange={(e) => set({ geo_radius_km: Number(e.target.value) })}
                          className="pr-10"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground text-sm">
                          km
                        </span>
                      </div>
                      {RADIUS_PRESETS.map((r) => (
                        <ToggleChip
                          key={r}
                          pressed={form.geo_radius_km === r}
                          onToggle={() => set({ geo_radius_km: r })}
                        >
                          {r} km
                        </ToggleChip>
                      ))}
                    </div>
                  </Field>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label>Métiers</Label>
                <p className="text-muted-foreground text-xs">
                  {form.category_codes.length
                    ? "Visible des candidats qui exercent au moins un de ces métiers."
                    : "Aucun métier choisi : visible de tous les candidats."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {JOB_CATEGORIES.map((c) => (
                    <ToggleChip
                      key={c.id}
                      pressed={form.category_codes.includes(c.id)}
                      onToggle={(on) =>
                        set({
                          category_codes: on
                            ? [...form.category_codes, c.id]
                            : form.category_codes.filter((x) => x !== c.id),
                        })
                      }
                    >
                      <span title={c.name}>{c.acronym}</span>
                    </ToggleChip>
                  ))}
                </div>
              </div>
            </Section>

            <Section title="Diffusion">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-sm">Active</p>
                  <p className="text-muted-foreground text-xs">
                    Suspendue, elle n'est plus affichée, même pendant sa période.
                  </p>
                </div>
                <Switch
                  checked={form.is_active}
                  onCheckedChange={(is_active) => set({ is_active })}
                  aria-label="Publicité active"
                />
              </div>
              <Field
                label="Ordre dans le carrousel"
                htmlFor="ad-order"
                hint="Les plus petits nombres passent en premier (5 publicités au plus par candidat)."
              >
                <Input
                  id="ad-order"
                  type="number"
                  value={form.sort_order}
                  onChange={(e) => set({ sort_order: Number(e.target.value) })}
                  className="w-28"
                />
              </Field>
            </Section>
          </form>

          <div className="flex shrink-0 items-center gap-2 border-border/60 border-t px-6 py-4">
            {form.id && can(access, "ads", "delete") && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Supprimer
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Annuler
              </Button>
              <Button
                type="submit"
                form="ad-form"
                disabled={saving || uploading || !can(access, "ads", "update")}
                title={can(access, "ads", "update") ? undefined : "Droit « Modifier » sur les publicités requis"}
              >
                {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {form.id ? "Enregistrer" : "Créer la publicité"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette publicité ?</AlertDialogTitle>
            <AlertDialogDescription>
              Elle disparaît de l'app, avec son visuel et ses statistiques. Pour l'arrêter sans perdre les chiffres,
              suspendez-la plutôt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
