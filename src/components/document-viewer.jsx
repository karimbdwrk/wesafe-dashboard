"use client";

import { useState } from "react";

import { Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { closeDocumentPreview, documentKind, useDocumentPreview } from "@/lib/document-viewer";

/**
 * Fenêtre d'aperçu des documents (voir lib/document-viewer.js) : image ou PDF
 * affichés sur place, téléchargement sans quitter la page.
 */
export function DocumentViewerHost() {
  const doc = useDocumentPreview();
  const [downloading, setDownloading] = useState(false);
  const kind = documentKind(doc?.url);

  // Téléchargement via un blob : le fichier s'enregistre sans ouvrir l'adresse de stockage
  async function download() {
    if (!doc?.url) return;
    setDownloading(true);
    try {
      const res = await fetch(doc.url);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const ext = String(doc.url).split(/[?#]/)[0].split(".").pop();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${doc.title}${ext && ext.length <= 5 ? `.${ext}` : ""}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      toast.error("Impossible de télécharger le document.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={!!doc} onOpenChange={(open) => !open && closeDocumentPreview()}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-4 rounded-2xl sm:max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="truncate">{doc?.title}</DialogTitle>
          <DialogDescription className="sr-only">Aperçu du document</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-muted/50 ring-1 ring-border/60">
          {doc?.loading ? (
            <Loader2 className="my-24 size-6 animate-spin text-muted-foreground" aria-label="Chargement" />
          ) : doc?.error || !doc?.url ? (
            <p className="my-24 px-6 text-center text-muted-foreground text-sm">Impossible d'afficher le document.</p>
          ) : kind === "pdf" ? (
            <iframe src={doc.url} title={doc.title} className="h-[72dvh] w-full bg-white" />
          ) : kind === "image" ? (
            // biome-ignore lint/performance/noImgElement: fichier privé servi par une URL signée
            <img src={doc.url} alt={doc.title} className="max-h-[72dvh] w-auto max-w-full object-contain" />
          ) : (
            <div className="my-16 flex flex-col items-center gap-3 px-6 text-center">
              <FileText className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-muted-foreground text-sm">
                Aperçu indisponible pour ce format. Téléchargez le fichier.
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" className="rounded-full" onClick={closeDocumentPreview}>
            Fermer
          </Button>
          <Button className="rounded-full" onClick={download} disabled={!doc?.url || downloading}>
            {downloading ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="mr-1.5 size-4" aria-hidden="true" />
            )}
            Télécharger
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
