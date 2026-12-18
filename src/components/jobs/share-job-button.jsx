"use client";

import { useState } from "react";

import { Check, Link2, Linkedin, Mail, Share, Share2 } from "lucide-react";
import { siFacebook, siWhatsapp, siX } from "simple-icons";
import { toast } from "sonner";

import { Press } from "@/components/landing/motion/press";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Partage d'une offre : lien public /jobs/<id> (ouvert dans l'app quand elle est
 * installée, liens universels). Copier le lien, WhatsApp, LinkedIn, Facebook, X,
 * e-mail, et la feuille de partage du système quand le navigateur la propose.
 *   variant="icon" : bouton rond (fiche publique, à côté des favoris)
 *   variant="pill" : bouton « Partager » (espace entreprise)
 */

function BrandIcon({ icon, className }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-4 fill-current", className)}>
      <path d={icon.path} />
    </svg>
  );
}

const open = (url) => window.open(url, "_blank", "noopener,noreferrer");

export function ShareJobButton({ job, variant = "icon", className }) {
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  const link = () => `${window.location.origin}/jobs/${job.id}`;
  const place = job.city ? ` à ${job.city}` : "";
  const company = job.companies?.name ? ` chez ${job.companies.name}` : "";
  const text = `${job.title}${company}${place}, sur WeSafe`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      toast.success("Lien de l'offre copié");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Impossible de copier le lien.");
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: job.title, text, url: link() });
    } catch {
      // Partage annulé par l'utilisateur : rien à signaler
    }
  }

  const enc = encodeURIComponent;
  const targets = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      icon: <BrandIcon icon={siWhatsapp} className="text-[#25D366]" />,
      go: () => open(`https://wa.me/?text=${enc(`${text}\n${link()}`)}`),
    },
    {
      key: "linkedin",
      label: "LinkedIn",
      icon: <Linkedin className="size-4 text-[#0A66C2]" aria-hidden="true" />,
      go: () => open(`https://www.linkedin.com/sharing/share-offsite/?url=${enc(link())}`),
    },
    {
      key: "facebook",
      label: "Facebook",
      icon: <BrandIcon icon={siFacebook} className="text-[#0866FF]" />,
      go: () => open(`https://www.facebook.com/sharer/sharer.php?u=${enc(link())}`),
    },
    {
      key: "x",
      label: "X (Twitter)",
      icon: <BrandIcon icon={siX} className="text-foreground" />,
      go: () => open(`https://x.com/intent/post?text=${enc(text)}&url=${enc(link())}`),
    },
    {
      key: "email",
      label: "E-mail",
      icon: <Mail className="size-4 text-muted-foreground" aria-hidden="true" />,
      go: () => {
        window.location.href = `mailto:?subject=${enc(`Offre : ${job.title}`)}&body=${enc(`${text}\n\n${link()}`)}`;
      },
    },
  ];

  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(o) => o && setCanNativeShare(typeof navigator !== "undefined" && !!navigator.share)}
    >
      {variant === "pill" ? (
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" className={cn("rounded-full", className)}>
            <Share2 className="mr-1.5 size-3.5" aria-hidden="true" />
            Partager
          </Button>
        </DropdownMenuTrigger>
      ) : (
        <Press className={className}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Partager l'offre"
              title="Partager l'offre"
              className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:text-foreground"
            >
              <Share className="size-[1.125rem]" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
        </Press>
      )}
      <DropdownMenuContent align="end" className="w-56 rounded-xl">
        <DropdownMenuLabel className="text-muted-foreground text-xs">Partager l&apos;offre</DropdownMenuLabel>
        <DropdownMenuItem onSelect={copy} className="gap-2.5">
          {copied ? (
            <Check className="size-4 text-emerald-600" aria-hidden="true" />
          ) : (
            <Link2 className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
          {copied ? "Lien copié" : "Copier le lien"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {targets.map((t) => (
          <DropdownMenuItem key={t.key} onSelect={t.go} className="gap-2.5">
            {t.icon}
            {t.label}
          </DropdownMenuItem>
        ))}
        {canNativeShare && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={nativeShare} className="gap-2.5">
              <Share className="size-4 text-muted-foreground" aria-hidden="true" />
              Plus d&apos;options…
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
