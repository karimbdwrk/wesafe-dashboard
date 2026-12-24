"use client";

import { useEffect, useRef, useState } from "react";

import { Loader2 } from "lucide-react";

/*
 * PDF dessiné page par page (pdf.js, chargé à la demande) : s'affiche dans
 * n'importe quel navigateur, téléphone compris, sans dépendre de son lecteur
 * PDF intégré (une iframe reste vide sur mobile ou si le navigateur télécharge
 * les PDF). Les pages sont rendues à la largeur du conteneur, nettes sur écran Retina.
 */

const MAX_PAGES = 30;

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

export function PdfPages({ url, title }) {
  const containerRef = useRef(null);
  const [state, setState] = useState({ status: "loading", pages: 0, truncated: false });

  useEffect(() => {
    let cancelled = false;
    let task = null;
    const container = containerRef.current;
    if (!container) return;
    container.replaceChildren();
    setState({ status: "loading", pages: 0, truncated: false });

    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        task = pdfjs.getDocument({ url, isEvalSupported: false });
        const pdf = await task.promise;
        if (cancelled) return;
        const count = Math.min(pdf.numPages, MAX_PAGES);
        const width = container.clientWidth || 720;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        for (let n = 1; n <= count; n++) {
          const page = await pdf.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = "block w-full bg-white shadow-sm";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${title ?? "Document"}, page ${n} sur ${pdf.numPages}`);
          container.appendChild(canvas);
          await page.render({ canvas, viewport }).promise;
          if (n === 1 && !cancelled) setState({ status: "rendering", pages: pdf.numPages, truncated: false });
        }
        if (!cancelled) setState({ status: "done", pages: pdf.numPages, truncated: pdf.numPages > MAX_PAGES });
      } catch (e) {
        if (!cancelled) {
          console.error("[pdf] affichage :", e);
          setState({ status: "error", pages: 0, truncated: false });
        }
      }
    })();

    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [url, title]);

  return (
    <div className="h-[72dvh] w-full overflow-y-auto bg-muted/40 p-3">
      {state.status === "loading" && (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Chargement du PDF" />
        </div>
      )}
      {state.status === "error" && (
        <p className="flex h-full items-center justify-center px-6 text-center text-muted-foreground text-sm">
          Impossible d'afficher ce PDF. Téléchargez-le pour l'ouvrir.
        </p>
      )}
      <div ref={containerRef} className="mx-auto flex max-w-3xl flex-col gap-3" />
      {state.truncated && (
        <p className="mt-3 text-center text-muted-foreground text-xs">
          Seules les {MAX_PAGES} premières pages sont affichées. Téléchargez le document pour le lire en entier.
        </p>
      )}
    </div>
  );
}
