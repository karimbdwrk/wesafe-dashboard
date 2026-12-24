/*
 * Tampon de l'entreprise : photo convertie en encre noire sur fond
 * transparent, comme dans l'app (miroir de wesafe-app/lib/stampMatrix.ts et
 * lib/stampToBW.ts — garder les mêmes valeurs).
 *
 * Pour chaque pixel : couleur noire, opacité = 0,5 − K × (luminance − seuil),
 * bornée entre 0 et 1. Plus le seuil est haut, plus d'encre est conservée.
 */

import { supabase } from "@/lib/supabase/supabaseClient";

/** Pente de la transition encre / fond autour du seuil. */
export const STAMP_K = 50;
export const LUMA_R = 0.299;
export const LUMA_G = 0.587;
export const LUMA_B = 0.114;

export const STAMP_THRESHOLD_MIN = 0.2;
export const STAMP_THRESHOLD_MAX = 0.95;
export const STAMP_FALLBACK_THRESHOLD = 0.6;

/** Taille de la vignette utilisée pour mesurer la luminance moyenne. */
const MEAN_SAMPLE_SIZE = 128;

/** Plus grand côté du PNG envoyé (l'app garde la taille de la photo recadrée). */
export const STAMP_MAX_SIZE = 1600;

const BUCKET = "stamps";

export const clampThreshold = (t) => Math.min(STAMP_THRESHOLD_MAX, Math.max(STAMP_THRESHOLD_MIN, t));

/** Seuil automatique d'après la luminance moyenne (0–1), comme dans l'app. */
export function autoThresholdFromMeanLuma(mean) {
  return clampThreshold((0.8 * Math.round(mean * 255) + 25.4) / 255);
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/** Luminance moyenne (0–1) d'une image, mesurée sur une vignette posée sur du blanc. */
export function measureMeanLuma(source) {
  const size = MEAN_SAMPLE_SIZE;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += LUMA_R * data[i] + LUMA_G * data[i + 1] + LUMA_B * data[i + 2];
  }
  return sum / (size * size * 255);
}

/** Seuil automatique d'une image (repli si la mesure échoue). */
export function computeAutoThreshold(source) {
  try {
    return autoThresholdFromMeanLuma(measureMeanLuma(source));
  } catch {
    return STAMP_FALLBACK_THRESHOLD;
  }
}

/**
 * Copie `source` (canvas) dans un canvas d'au plus `maxSize` px de côté,
 * sur fond blanc (la photo recadrée de l'app est opaque).
 */
export function scaledCopy(source, maxSize) {
  const ratio = Math.min(1, maxSize / Math.max(source.width, source.height));
  const canvas = makeCanvas(source.width * ratio, source.height * ratio);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Écrit dans `target` (même taille que `source`) l'encre noire sur fond
 * transparent, au seuil `threshold`. `source` doit être opaque (scaledCopy).
 */
export function renderStamp(source, target, threshold) {
  const w = source.width;
  const h = source.height;
  if (target.width !== w) target.width = w;
  if (target.height !== h) target.height = h;
  const input = source.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h);
  const out = new ImageData(w, h);
  const src = input.data;
  const dst = out.data;
  // opacité = 0,5 + K·t − K·lum (lum en 0–255 ramenée à 0–1)
  const offset = 0.5 + STAMP_K * threshold;
  const kr = (STAMP_K * LUMA_R) / 255;
  const kg = (STAMP_K * LUMA_G) / 255;
  const kb = (STAMP_K * LUMA_B) / 255;
  for (let i = 0; i < src.length; i += 4) {
    const a = offset - kr * src[i] - kg * src[i + 1] - kb * src[i + 2];
    dst[i + 3] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255);
  }
  target.getContext("2d").putImageData(out, 0, 0);
  return target;
}

/** PNG final du tampon (encre noire, fond transparent). */
export function stampToBlob(source, threshold) {
  const opaque = scaledCopy(source, STAMP_MAX_SIZE);
  const canvas = renderStamp(opaque, makeCanvas(opaque.width, opaque.height), threshold);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG non généré"))), "image/png"),
  );
}

/**
 * Envoie le tampon dans le bucket `stamps` et le soumet à vérification.
 * Nom « <id de l'entreprise>-stamp-<horodatage>.png » ; URL au format de
 * l'app (…/storage/v1/object/stamps/<fichier>, bucket privé, lue par lien signé).
 */
export async function uploadStamp(companyId, blob) {
  const filename = `${companyId}-stamp-${Date.now()}.png`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filename, blob, { contentType: "image/png", cacheControl: "3600" });
  if (uploadError) throw uploadError;
  const payload = {
    stamp_url: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${filename}`,
    stamp_status: "pending",
  };
  const { error } = await supabase.from("companies").update(payload).eq("id", companyId);
  if (error) throw error;
  return payload;
}
