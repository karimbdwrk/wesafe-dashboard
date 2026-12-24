"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ImagePlus, Loader2, RotateCw, Wand2, ZoomIn, ZoomOut } from "lucide-react";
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
import {
  clampThreshold,
  computeAutoThreshold,
  renderStamp,
  STAMP_THRESHOLD_MAX,
  STAMP_THRESHOLD_MIN,
  scaledCopy,
  stampToBlob,
  uploadStamp,
} from "@/lib/stamp";
import { cn } from "@/lib/utils";

/*
 * Envoi du tampon depuis le site, comme dans l'app (app/stamp.jsx) :
 * 1. choix de la photo ; 2. recadrage au carré (déplacer, zoomer, pivoter,
 * comme CropPreview) ; 3. réglage du seuil avec aperçu (StampPreview) ;
 * 4. PNG noir sur fond transparent envoyé dans le bucket `stamps`, statut
 * « en attente » de vérification.
 */

const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
/** Taille de l'aperçu recalculé à chaque mouvement du curseur (rapide). */
const PREVIEW_SIZE = 480;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };
    img.src = url;
  });
}

/** Image (ou canvas) dans un canvas, tournée de `quarterTurns` × 90° dans le sens horaire. */
function toCanvas(source, quarterTurns = 0) {
  const w = source.naturalWidth ?? source.width;
  const h = source.naturalHeight ?? source.height;
  const turn = ((quarterTurns % 4) + 4) % 4;
  const canvas = document.createElement("canvas");
  canvas.width = turn % 2 ? h : w;
  canvas.height = turn % 2 ? w : h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.drawImage(source, -w / 2, -h / 2);
  return canvas;
}

/* ─── Étape 2 : recadrage carré ─────────────────────────────────────────── */

function CropStep({ source, onRotate, onConfirm, onBack }) {
  const frameRef = useRef(null);
  const displayRef = useRef(null);
  const [frame, setFrame] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef(null);

  const w = source.width;
  const h = source.height;
  const minScale = frame ? Math.max(frame / w, frame / h) : 1;
  const scale = minScale * zoom;

  // Taille réelle du cadre (s'adapte à la largeur de la fenêtre)
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrame(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Image affichée : le canvas source copié dans le canvas visible
  useEffect(() => {
    const c = displayRef.current;
    if (!c) return;
    const copy = scaledCopy(source, 1400);
    c.width = copy.width;
    c.height = copy.height;
    c.getContext("2d").drawImage(copy, 0, 0);
  }, [source]);

  const clamp = useCallback(
    (p, s) => ({
      x: Math.min(0, Math.max(frame - w * s, p.x)),
      y: Math.min(0, Math.max(frame - h * s, p.y)),
    }),
    [frame, w, h],
  );

  // Nouvelle image (ou rotation) : centrée, zoom minimal
  useEffect(() => {
    if (!frame) return;
    const s = Math.max(frame / w, frame / h);
    setZoom(1);
    setPos({ x: (frame - w * s) / 2, y: (frame - h * s) / 2 });
  }, [frame, w, h]);

  /** Zoom autour d'un point du cadre (centre par défaut). */
  const zoomTo = useCallback(
    (next, cx = frame / 2, cy = frame / 2) => {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
      const s = minScale * z;
      setPos((p) => {
        const ix = (cx - p.x) / scale;
        const iy = (cy - p.y) / scale;
        return clamp({ x: cx - ix * s, y: cy - iy * s }, s);
      });
      setZoom(z);
    },
    [frame, minScale, scale, clamp],
  );

  // Molette / pincement du pavé tactile (écouteur non passif pour bloquer le défilement)
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomTo(zoom * Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom, zoomTo]);

  function onPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: pos };
  }
  function onPointerMove(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPos(clamp({ x: d.start.x + e.clientX - d.x, y: d.start.y + e.clientY - d.y }, scale));
  }
  function onPointerUp(e) {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }

  function onKeyDown(e) {
    const step = e.shiftKey ? 40 : 10;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      setPos((p) => clamp({ x: p.x + dx, y: p.y + dy }, scale));
    } else if (e.key === "+" || e.key === "=") zoomTo(zoom * 1.15);
    else if (e.key === "-") zoomTo(zoom / 1.15);
  }

  function confirm() {
    const size = frame / scale;
    const out = document.createElement("canvas");
    const side = Math.round(Math.min(size, 2400));
    out.width = side;
    out.height = side;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, side, side);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, -pos.x / scale, -pos.y / scale, size, size, 0, 0, side, side);
    onConfirm(out);
  }

  return (
    <>
      <div className="flex flex-col items-center gap-4 py-1">
        <div
          ref={frameRef}
          role="application"
          aria-label="Zone de recadrage : glissez pour déplacer, molette ou +/- pour zoomer"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: zone de recadrage, clavier géré (flèches, +/-)
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          className="relative aspect-square w-full max-w-[18rem] cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-white outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        >
          <canvas
            ref={displayRef}
            className="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left"
            style={{
              width: w * scale,
              height: h * scale,
              transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
            }}
          />
          {/* Repères des tiers + bord du cadre */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-primary/70 ring-inset"
            style={{
              backgroundImage:
                "linear-gradient(to right, transparent calc(33.33% - 0.5px), rgb(255 255 255 / 0.55) calc(33.33% - 0.5px), rgb(255 255 255 / 0.55) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgb(255 255 255 / 0.55) calc(66.66% - 0.5px), rgb(255 255 255 / 0.55) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)), linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgb(255 255 255 / 0.55) calc(33.33% - 0.5px), rgb(255 255 255 / 0.55) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgb(255 255 255 / 0.55) calc(66.66% - 0.5px), rgb(255 255 255 / 0.55) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px))",
            }}
          />
        </div>

        <div className="flex w-full max-w-[18rem] items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 rounded-full"
            onClick={() => zoomTo(zoom / 1.25)}
            aria-label="Dézoomer"
          >
            <ZoomOut className="size-4" aria-hidden="true" />
          </Button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => zoomTo(Number(e.target.value))}
            aria-label="Zoom"
            className="h-1.5 flex-1 cursor-pointer accent-primary"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 rounded-full"
            onClick={() => zoomTo(zoom * 1.25)}
            aria-label="Zoomer"
          >
            <ZoomIn className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="ml-1 size-8 shrink-0 rounded-full"
            onClick={onRotate}
            aria-label="Pivoter d'un quart de tour"
          >
            <RotateCw className="size-4" aria-hidden="true" />
          </Button>
        </div>
        <p className="text-center text-muted-foreground text-xs">
          Glissez pour placer le tampon dans le cadre, zoomez pour qu'il le remplisse.
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" className="rounded-full" onClick={onBack}>
          Autre photo
        </Button>
        <Button type="button" className="rounded-full" onClick={confirm} disabled={!frame}>
          Utiliser ce cadrage
        </Button>
      </DialogFooter>
    </>
  );
}

/* ─── Étape 3 : réglage du seuil ────────────────────────────────────────── */

function ThresholdStep({ cropped, saving, onBack, onSave }) {
  const previewRef = useRef(null);
  const small = useRef(null);
  const [auto] = useState(() => computeAutoThreshold(cropped));
  const [threshold, setThreshold] = useState(auto);

  // Aperçu réduit, recalculé à chaque image (rAF : une seule passe par frame)
  useEffect(() => {
    if (!small.current) small.current = scaledCopy(cropped, PREVIEW_SIZE);
    const id = requestAnimationFrame(() => {
      if (previewRef.current) renderStamp(small.current, previewRef.current, threshold);
    });
    return () => cancelAnimationFrame(id);
  }, [cropped, threshold]);

  const isAuto = Math.abs(threshold - auto) < 0.005;

  return (
    <>
      <div className="flex flex-col items-center gap-4 py-1">
        <div className="flex aspect-square w-full max-w-[18rem] items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-white p-3 shadow-xs">
          <canvas ref={previewRef} className="max-h-full max-w-full" aria-label="Aperçu du tampon" role="img" />
        </div>

        <div className="flex w-full max-w-[18rem] flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-sm tabular-nums">Seuil : {Math.round(threshold * 100)} %</span>
            <Button
              type="button"
              variant={isAuto ? "secondary" : "outline"}
              size="sm"
              className="h-7 rounded-full px-3 text-xs"
              onClick={() => setThreshold(auto)}
              disabled={isAuto || saving}
            >
              <Wand2 className="mr-1 size-3.5" aria-hidden="true" />
              Auto
            </Button>
          </div>
          <input
            type="range"
            min={STAMP_THRESHOLD_MIN}
            max={STAMP_THRESHOLD_MAX}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(clampThreshold(Number(e.target.value)))}
            disabled={saving}
            aria-label="Seuil"
            aria-valuetext={`${Math.round(threshold * 100)} %`}
            className="h-1.5 w-full cursor-pointer accent-primary"
          />
          <div className="flex justify-between text-muted-foreground text-xs">
            <span>Plus d'encre effacée</span>
            <span>Plus d'encre conservée</span>
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" className="rounded-full" onClick={onBack} disabled={saving}>
          Recadrer
        </Button>
        <Button type="button" className="rounded-full" onClick={() => onSave(threshold)} disabled={saving}>
          {saving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
          {saving ? "Traitement…" : "Valider"}
        </Button>
      </DialogFooter>
    </>
  );
}

/* ─── Fenêtre ───────────────────────────────────────────────────────────── */

const STEP_TEXT = {
  pick: {
    title: "Ajouter le tampon",
    description: "Photographiez votre tampon sur une feuille blanche, bien à plat et à la lumière du jour.",
  },
  crop: { title: "Recadrer le tampon", description: "Le tampon doit remplir le cadre carré, sans bord de feuille." },
  adjust: {
    title: "Ajuster le tampon",
    description: "Réglez le seuil pour que l'encre soit bien noire et le fond totalement effacé.",
  },
};

export function StampDialog({ open, onOpenChange, companyId, onUploaded }) {
  const inputRef = useRef(null);
  const [step, setStep] = useState("pick");
  const [image, setImage] = useState(null); // image d'origine
  const [turns, setTurns] = useState(0);
  const [source, setSource] = useState(null); // canvas tourné
  const [cropped, setCropped] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (image) setSource(toCanvas(image, turns));
  }, [image, turns]);

  function reset() {
    setStep("pick");
    setImage(null);
    setSource(null);
    setCropped(null);
    setTurns(0);
  }

  function close(next) {
    if (saving) return;
    if (!next) reset();
    onOpenChange(next);
  }

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choisissez une photo (JPG, PNG, WebP…).");
    if (file.size > MAX_FILE_SIZE) return toast.error("Photo trop lourde : 15 Mo maximum.");
    try {
      setImage(await loadImage(file));
      setTurns(0);
      setStep("crop");
    } catch {
      toast.error("Impossible de lire cette photo.");
    }
  }

  async function save(threshold) {
    setSaving(true);
    try {
      const blob = await stampToBlob(cropped, threshold);
      const payload = await uploadStamp(companyId, blob);
      toast.success("Tampon envoyé", { description: "Notre équipe le vérifie. Vous serez notifié dès sa validation." });
      onUploaded?.(payload);
      setSaving(false);
      reset();
      onOpenChange(false);
    } catch (err) {
      console.error("Envoi du tampon :", err);
      toast.error("Échec de l'envoi du tampon", { description: err?.message });
      setSaving(false);
    }
  }

  const text = STEP_TEXT[step];

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>

        <ol className="flex items-center gap-1.5" aria-label="Étapes">
          {["pick", "crop", "adjust"].map((s, i) => {
            const index = ["pick", "crop", "adjust"].indexOf(step);
            return (
              <li
                key={s}
                aria-current={s === step ? "step" : undefined}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors duration-300",
                  i <= index ? "bg-primary" : "bg-muted",
                )}
              />
            );
          })}
        </ol>

        <input ref={inputRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={pick} />

        {step === "pick" && (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-border/70 border-dashed text-muted-foreground outline-none transition-[background-color,transform] duration-150 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] active:duration-0"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ImagePlus className="size-6" aria-hidden="true" />
              </span>
              <span className="font-medium text-foreground text-sm">Choisir une photo</span>
              <span className="max-w-[16rem] text-center text-xs leading-relaxed">
                Sur téléphone, vous pouvez aussi prendre la photo directement.
              </span>
            </button>
            <ul className="flex flex-col gap-1.5 text-muted-foreground text-xs leading-relaxed">
              <li>• Encre bien encrée, sans bavure, sur une feuille blanche.</li>
              <li>• Photo nette, sans ombre ni reflet.</li>
              <li>• Une fois validé par l'équipe, le tampon ne pourra plus être modifié.</li>
            </ul>
            <DialogFooter>
              <Button type="button" variant="ghost" className="rounded-full" onClick={() => close(false)}>
                Annuler
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "crop" && source && (
          <CropStep
            source={source}
            onRotate={() => setTurns((t) => t + 1)}
            onBack={() => inputRef.current?.click()}
            onConfirm={(c) => {
              setCropped(c);
              setStep("adjust");
            }}
          />
        )}

        {step === "adjust" && cropped && (
          <ThresholdStep cropped={cropped} saving={saving} onBack={() => setStep("crop")} onSave={save} />
        )}
      </DialogContent>
    </Dialog>
  );
}
