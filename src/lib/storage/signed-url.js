/**
 * Liens temporaires (URL signées) des fichiers Supabase Storage à partir de
 * l'URL enregistrée en base. Signatures, tampons et contrats passent en
 * buckets privés : leur URL « publique » ne s'ouvrira plus.
 * Même logique que wesafe-app/utils/signedStorageUrl.js.
 */
import { useEffect, useState } from "react";

import { supabase } from "@/lib/supabase/supabaseClient";

// …/storage/v1/object/[public|sign|authenticated/]<bucket>/<chemin> (les
// tampons sont enregistrés sans « public/ »)
const STORAGE_URL_RE = /storage\/v1\/object\/(?:(?:public|sign|authenticated)\/)?([^/]+)\/([^?#]+)/;

/** { bucket, path } d'une URL Supabase Storage, ou null. */
export function parseStorageUrl(url) {
  const match = String(url || "").match(STORAGE_URL_RE);
  return match ? { bucket: match[1], path: decodeURIComponent(match[2]) } : null;
}

/** URL signée, ou l'URL d'origine si la signature échoue. */
export async function signedOrOriginal(url, expiresIn = 3600) {
  const parsed = parseStorageUrl(url);
  if (!parsed) return url;
  const { data, error } = await supabase.storage.from(parsed.bucket).createSignedUrl(parsed.path, expiresIn);
  return error || !data?.signedUrl ? url : data.signedUrl;
}

/** Copie de `obj` dont les champs `keys` (URLs Storage) sont signés. */
export async function withSignedUrls(obj, keys) {
  if (!obj) return obj;
  const signed = await Promise.all(keys.map((k) => signedOrOriginal(obj[k])));
  return { ...obj, ...Object.fromEntries(keys.map((k, i) => [k, signed[i] ?? obj[k]])) };
}

/** Ouvre un fichier Storage dans un nouvel onglet via un lien temporaire. */
export async function openStorageFile(url) {
  // Onglet ouvert au clic pour ne pas être bloqué par le navigateur
  const win = window.open("", "_blank");
  const signed = await signedOrOriginal(url, 600);
  if (win) win.location.href = signed;
  else window.location.href = signed;
}

/** Hook : URL signée de `url` (undefined pendant la signature). */
export function useSignedUrl(url) {
  const [signed, setSigned] = useState({ from: null, url: undefined });
  useEffect(() => {
    let active = true;
    if (!url) return;
    signedOrOriginal(url, 600).then((u) => active && setSigned({ from: url, url: u }));
    return () => {
      active = false;
    };
  }, [url]);
  if (!url) return url;
  return signed.from === url ? signed.url : undefined;
}
