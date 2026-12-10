"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Building2, Camera, ImagePlus, Loader2 } from "lucide-react";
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
import { uploadCenterLogo } from "@/lib/training/center";
import { cn } from "@/lib/utils";

import { Segmented } from "./center-ui";

const OUTPUT_SIZE = 512;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Initiales du nom du centre (« Académie Sécurité » → « AS »). */
function initials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/**
 * Logo du centre : carré arrondi (un logo n'est pas une personne, ses coins ne
 * sont pas rognés en cercle), fond blanc derrière l'image, initiales sinon.
 */
export function CenterLogo({ url, name, className }) {
  // URL en échec (fichier supprimé, réseau) : repli sur les initiales
  const [failedUrl, setFailedUrl] = useState(null);
  const src = url && url !== failedUrl ? url : null;
  return (
    <span
      className={cn(
        "flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[22%] font-semibold text-primary text-xl",
        src ? "border border-border/60 bg-white" : "bg-primary/10",
        className,
      )}
    >
      {src ? (
        // biome-ignore lint/performance/noImgElement: logo hébergé sur Supabase Storage, domaine non déclaré pour next/image
        <img
          src={src}
          alt={name ? `Logo de ${name}` : "Logo du centre"}
          className="size-full object-cover"
          onError={() => setFailedUrl(src)}
        />
      ) : initials(name) ? (
        <span className="tracking-[-0.02em]" aria-hidden="true">
          {initials(name)}
        </span>
      ) : (
        <Building2 className="size-1/2" aria-hidden="true" />
      )}
    </span>
  );
}

/** Charge un fichier image dans un <img> décodé. */
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };
    img.src = url;
  });
}

/**
 * Recadre l'image en carré de 512 px sur fond blanc.
 * fit = "cover" : remplit le carré (centré) ; "contain" : logo entier, marges blanches.
 */
function renderSquare(img, fit) {
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  const scale =
    fit === "cover"
      ? Math.max(OUTPUT_SIZE / img.naturalWidth, OUTPUT_SIZE / img.naturalHeight)
      : Math.min(OUTPUT_SIZE / img.naturalWidth, OUTPUT_SIZE / img.naturalHeight) * 0.86;
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (OUTPUT_SIZE - w) / 2, (OUTPUT_SIZE - h) / 2, w, h);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
}

/**
 * Logo cliquable avec pastille appareil photo (comme dans l'app) : ouvre une
 * fenêtre pour choisir une image, l'ajuster au carré et l'enregistrer.
 */
export function CenterLogoUploader({ center, onUploaded }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [logoUrl, setLogoUrl] = useState(center?.logo_url ?? null);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState(null); // { img, url }
  const [fit, setFit] = useState("contain");
  const [saving, setSaving] = useState(false);

  // Libère l'URL temporaire de l'aperçu
  useEffect(() => () => source && URL.revokeObjectURL(source.url), [source]);

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choisissez une image (PNG, JPG, WebP…).");
    if (file.size > MAX_FILE_SIZE) return toast.error("Image trop lourde : 10 Mo maximum.");
    try {
      const loaded = await loadImage(file);
      // Logo presque carré : on remplit ; logo allongé : on le garde entier
      const ratio = loaded.img.naturalWidth / loaded.img.naturalHeight;
      setFit(ratio > 0.85 && ratio < 1.18 ? "cover" : "contain");
      setSource(loaded);
    } catch {
      toast.error("Impossible de lire cette image.");
    }
  }

  async function save() {
    if (!source || !center?.id) return;
    setSaving(true);
    try {
      const blob = await renderSquare(source.img, fit);
      const url = await uploadCenterLogo(center.id, blob);
      setLogoUrl(url);
      onUploaded?.(url);
      toast.success("Logo enregistré.");
      close();
    } catch (err) {
      console.error("Envoi du logo :", err);
      toast.error("Logo non enregistré", { description: "L'envoi de l'image a échoué. Réessayez." });
    } finally {
      setSaving(false);
    }
  }

  function close() {
    setOpen(false);
    setSource(null);
  }

  const preview = source?.url ?? logoUrl;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={logoUrl ? "Modifier le logo du centre" : "Ajouter un logo"}
        className="group relative w-fit rounded-[22%] outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 active:scale-95 active:duration-0"
      >
        <CenterLogo url={logoUrl} name={center?.name} className="size-24 text-3xl" />
        <span
          className="absolute -right-1.5 -bottom-1.5 flex size-8 items-center justify-center rounded-full border-[3px] border-card bg-primary text-primary-foreground transition-transform group-hover:scale-105"
          aria-hidden="true"
        >
          <Camera className="size-3.5" strokeWidth={2.25} />
        </span>
      </button>

      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Logo du centre</DialogTitle>
            <DialogDescription>
              Utilisez une image nette, de préférence sur fond blanc. Le logo apparaît sur vos formations et sur la page
              publique de votre centre.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4 py-2">
            {/* Aperçu du rendu final : carré sur fond blanc */}
            <div className="flex size-44 items-center justify-center overflow-hidden rounded-[22%] border border-border/60 bg-white shadow-sm">
              {preview ? (
                // biome-ignore lint/performance/noImgElement: aperçu local (blob) ou logo Supabase
                <img
                  src={preview}
                  alt="Aperçu du logo"
                  className={cn(
                    "size-full",
                    source && fit === "contain" ? "scale-[0.86] object-contain" : "object-cover",
                  )}
                />
              ) : (
                <ImagePlus className="size-10 text-muted-foreground" aria-hidden="true" />
              )}
            </div>
            {source && (
              <Segmented
                label="Ajustement du logo"
                value={fit}
                onChange={setFit}
                options={[
                  { key: "contain", label: "Logo entier" },
                  { key: "cover", label: "Remplir le carré" },
                ]}
              />
            )}
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={pick}
            />
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => inputRef.current?.click()}
              disabled={saving}
            >
              <ImagePlus className="mr-1.5 size-4" aria-hidden="true" />
              {source ? "Choisir une autre image" : logoUrl ? "Changer d'image" : "Choisir une image"}
            </Button>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" className="rounded-full" onClick={close} disabled={saving}>
              Annuler
            </Button>
            <Button type="button" className="rounded-full" onClick={save} disabled={!source || saving}>
              {saving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
