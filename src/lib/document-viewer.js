"use client";

/**
 * Aperçu des documents envoyés (justificatifs, KBIS, contrats…) dans une
 * fenêtre sur la même page, plutôt qu'un nouvel onglet sur l'adresse de
 * stockage. `previewDocument` peut être appelé de n'importe où ; la fenêtre
 * (DocumentViewerHost, components/document-viewer.jsx) est montée une fois
 * dans le layout racine.
 */
import { useSyncExternalStore } from "react";

let state = null;
const listeners = new Set();

const emit = (next) => {
  state = next;
  for (const l of listeners) l();
};

/**
 * Ouvre l'aperçu. `url` : adresse déjà lisible ; `load` : fonction async qui
 * la renvoie (URL signée), appelée à l'ouverture. `title` : titre affiché.
 */
export function previewDocument({ url, load, title }) {
  const id = Date.now();
  emit({ id, title: title || "Document", url: null, kind: null, loading: true, error: false });
  Promise.resolve()
    .then(() => url ?? load?.())
    .then(async (u) => {
      if (!u) throw new Error("introuvable");
      const kind = await resolveKind(u);
      if (state?.id === id) emit({ ...state, url: u, kind, loading: false });
    })
    .catch(() => state?.id === id && emit({ ...state, loading: false, error: true }));
}

/** Type d'après l'extension, sinon d'après l'en-tête Content-Type du fichier. */
async function resolveKind(url) {
  const kind = documentKind(url);
  if (kind !== "other") return kind;
  try {
    const res = await fetch(url, { method: "HEAD" });
    const type = res.headers.get("content-type") ?? "";
    if (type.includes("pdf")) return "pdf";
    if (type.startsWith("image/")) return "image";
  } catch {
    // Type inconnu : proposé au téléchargement
  }
  return "other";
}

export const closeDocumentPreview = () => emit(null);

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useDocumentPreview = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => null,
  );

/** Type d'aperçu d'après l'adresse : pdf, image ou autre. */
export function documentKind(url) {
  const path = String(url || "")
    .split(/[?#]/)[0]
    .toLowerCase();
  if (path.endsWith(".pdf")) return "pdf";
  if (/\.(jpe?g|png|webp|gif|heic|heif|avif)$/.test(path)) return "image";
  return "other";
}
