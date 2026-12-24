/**
 * Liens temporaires (URL signées) des fichiers Supabase Storage à partir de
 * l'URL enregistrée en base. Signatures, tampons et contrats passent en
 * buckets privés : leur URL « publique » ne s'ouvrira plus.
 * Même logique que wesafe-app/utils/signedStorageUrl.js.
 */
import { useEffect, useState } from "react";

import { previewDocument } from "@/lib/document-viewer";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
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

/**
 * Comme signedOrOriginal, avec un repli serveur (/api/storage/sign) pour les
 * fichiers de l'utilisateur que la règle du bucket ne lui laisse pas lire
 * (pièces d'identité : ajout seulement). Null si rien n'est lisible.
 */
async function signedForViewer(url, expiresIn) {
  const parsed = parseStorageUrl(url);
  if (!parsed) return url;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  // Sa propre pièce d'identité : lecture refusée par la règle du bucket, inutile d'essayer
  const ownIdentity = parsed.bucket === "identity-documents" && parsed.path.startsWith(`${session?.user?.id}/`);
  if (!ownIdentity) {
    const { data } = await supabase.storage.from(parsed.bucket).createSignedUrl(parsed.path, expiresIn);
    if (data?.signedUrl) return data.signedUrl;
  }
  const res = await postWithAuth("/api/storage/sign", parsed).catch(() => null);
  const body = res?.ok ? await res.json().catch(() => null) : null;
  return body?.url ?? null;
}

/** Copie de `obj` dont les champs `keys` (URLs Storage) sont signés. */
export async function withSignedUrls(obj, keys) {
  if (!obj) return obj;
  const signed = await Promise.all(keys.map((k) => signedOrOriginal(obj[k])));
  return { ...obj, ...Object.fromEntries(keys.map((k, i) => [k, signed[i] ?? obj[k]])) };
}

/** Affiche un fichier Storage dans la fenêtre d'aperçu (lien temporaire), sans quitter la page. */
export function openStorageFile(url, title) {
  previewDocument({ title, load: () => signedForViewer(url, 600) });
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
