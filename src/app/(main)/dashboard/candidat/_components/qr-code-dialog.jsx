"use client";

import { useEffect, useState } from "react";

import { BadgeCheck, Loader2, QrCode } from "lucide-react";
import QRCode from "qrcode";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { generateQrToken } from "@/lib/candidate/offers";

/*
 * QR code de présentation du candidat (miroir de la feuille QR de
 * wesafe-app/app/account.jsx) : jeton à usage court (Edge Function
 * generate-qr-token, 30 s) encodé en wesafe://profile?token=…, que le
 * recruteur scanne avec l'app. Disponible une fois le profil vérifié.
 */

const PERIOD = 30;

function lockedText(status) {
  if (status === "rejected")
    return "Votre profil n'a pas été validé. Corrigez les éléments demandés pour obtenir votre QR code.";
  if (status === "suspended") return "Votre compte est suspendu. Contactez le support pour plus d'informations.";
  return "Votre QR code sera disponible dès que votre profil aura été vérifié par l'équipe WeSafe. Complétez votre profil pour lancer la vérification.";
}

export function QrCodeButton({ profile }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="rounded-full" onClick={() => setOpen(true)}>
        <QrCode className="mr-1.5 size-4" aria-hidden="true" />
        Mon QR code
      </Button>
      <QrCodeDialog open={open} onOpenChange={setOpen} profile={profile} />
    </>
  );
}

function QrCodeDialog({ open, onOpenChange, profile }) {
  const available = profile?.profile_status === "verified";
  const [svg, setSvg] = useState(null);
  const [failed, setFailed] = useState(false);
  const [left, setLeft] = useState(PERIOD);
  const name = [profile?.firstname, profile?.lastname].filter(Boolean).join(" ");

  // Nouveau jeton à l'ouverture puis toutes les 30 s ; compte à rebours entre les deux
  useEffect(() => {
    if (!open || !available) return;
    let cancelled = false;
    let expiresAt = 0;
    async function refresh() {
      try {
        const token = await generateQrToken();
        const markup = await QRCode.toString(`wesafe://profile?token=${token}`, {
          type: "svg",
          margin: 0,
          errorCorrectionLevel: "M",
          color: { dark: "#0B1220", light: "#FFFFFF" },
        });
        if (cancelled) return;
        setSvg(markup);
        setFailed(false);
        expiresAt = Date.now() + PERIOD * 1000;
        setLeft(PERIOD);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    refresh();
    const renew = setInterval(refresh, PERIOD * 1000);
    const tick = setInterval(() => {
      if (expiresAt) setLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    }, 250);
    return () => {
      cancelled = true;
      clearInterval(renew);
      clearInterval(tick);
      setSvg(null);
    };
  }, [open, available]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{available ? "Mon QR code" : "QR code indisponible"}</DialogTitle>
          <DialogDescription>
            {available
              ? "Présentez-le au recruteur : il le scanne avec l'app WeSafe pour ouvrir votre profil vérifié."
              : lockedText(profile?.profile_status)}
          </DialogDescription>
        </DialogHeader>

        {available ? (
          <div className="flex flex-col items-center gap-4">
            {/* Carte toujours blanche, encre sombre : lisible par les scanners, même en thème sombre */}
            <div className="w-full max-w-[17rem] rounded-3xl border border-border bg-white p-5 text-[#0B1220] shadow-[0_12px_28px_-12px_rgb(0_0_0/0.18)]">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 font-semibold text-sm">
                  {profile?.avatar_url ? (
                    // biome-ignore lint/performance/noImgElement: avatar hébergé sur Supabase Storage
                    <img src={profile.avatar_url} alt="" className="size-full object-cover" />
                  ) : (
                    (profile?.firstname?.[0] ?? "").toUpperCase()
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-sm">{name || "Mon profil"}</span>
                  <span className="flex items-center gap-1 text-emerald-600 text-xs">
                    <BadgeCheck className="size-3.5" aria-hidden="true" />
                    Profil vérifié · WeSafe
                  </span>
                </span>
              </div>
              <div className="relative aspect-square w-full" role="img" aria-label="QR code de votre profil">
                {svg ? (
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG produit localement par la bibliothèque qrcode
                  <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
                ) : (
                  <div className="flex size-full items-center justify-center rounded-lg bg-slate-50 text-center text-slate-500 text-sm">
                    {failed ? (
                      "Impossible de générer le code. Vérifiez votre connexion."
                    ) : (
                      <Loader2 className="size-6 animate-spin" aria-hidden="true" />
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex w-full max-w-[17rem] flex-col gap-1.5">
              <div className="h-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-linear"
                  style={{ width: svg ? `${(left / PERIOD) * 100}%` : "0%" }}
                />
              </div>
              <p className="text-center text-muted-foreground text-xs" aria-live="off">
                {svg ? `Nouveau code dans ${left} s. ` : ""}Le code change toutes les 30 secondes pour protéger votre
                profil.
              </p>
            </div>
          </div>
        ) : (
          <Button className="rounded-full" onClick={() => onOpenChange(false)}>
            Compris
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
