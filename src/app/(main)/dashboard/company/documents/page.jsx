"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import {
  BadgeCheck,
  Check,
  Clock,
  Eye,
  FileText,
  Info,
  Loader2,
  Lock,
  PenLine,
  Smartphone,
  Stamp,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  Meter,
  PageHeader,
  PageSkeleton,
  StatusBanner,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openStorageFile, useSignedUrl } from "@/lib/storage/signed-url";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { companyBanner, companyDocuments, DOC_STATUS, formatSiret } from "../_components/company-docs";
import { StampDialog } from "./_components/stamp-dialog";

/*
 * Documents de l'entreprise, séparés de « Mon entreprise » : K-BIS et SIRET
 * (envoyés ici, bucket pro-documents, vérifiés par l'équipe), tampon (photo
 * envoyée ici ou dans l'app, seuil réglable : StampDialog) et signature
 * (manuscrite, dans l'app uniquement). Signature et tampon validés ne se
 * modifient plus, comme dans l'app.
 */

const TILE = {
  verified: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400",
  missing: "bg-muted text-muted-foreground",
};

const DOC_ICON = { kbis: FileText, signature: PenLine, stamp: Stamp };

const DOC_TEXT = {
  kbis: "Atteste l'existence de votre entreprise. PDF ou image, de moins de 3 mois. Indispensable à l'activation du compte.",
  signature: "Apposée sur les contrats que vous signez avec les candidats.",
  stamp: "Apposé à côté de votre signature sur les contrats.",
};

/** Petite marque d'état : coche, horloge, croix ou rond vide. */
function StateMark({ status }) {
  const Icon = { verified: Check, pending: Clock, rejected: X }[status];
  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full",
        status === "verified" && "bg-emerald-500 text-white",
        status === "pending" && "bg-amber-500 text-white",
        status === "rejected" && "bg-red-500 text-white",
        status === "missing" && "border-2 border-muted-foreground/30 border-dashed",
      )}
      aria-hidden="true"
    >
      {Icon && <Icon className="size-3" strokeWidth={3} />}
    </span>
  );
}

function DocCard({ doc, children }) {
  const Icon = DOC_ICON[doc.key];
  return (
    <section
      id={doc.key}
      className="flex scroll-mt-24 flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs"
    >
      <div className="flex items-start gap-3.5">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", TILE[doc.status])}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="font-semibold tracking-[-0.01em]">{doc.title}</h2>
            <StatusPill map={DOC_STATUS} status={doc.status} />
          </div>
          <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{DOC_TEXT[doc.key]}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** K-BIS + SIRET : envoyés depuis le site, vérifiés par l'équipe. */
function KbisCard({ company, doc, onUpdate }) {
  const [uploading, setUploading] = useState(false);
  const [siret, setSiret] = useState(formatSiret(company.siret));
  const inputRef = useRef(null);
  const isVerified = doc.status === "verified";

  useEffect(() => {
    setSiret(formatSiret(company.siret));
  }, [company.siret]);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const rawSiret = siret.replace(/\D/g, "");
    if (rawSiret.length > 0 && rawSiret.length !== 14) {
      toast.error("Le numéro SIRET doit comporter 14 chiffres.");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${company.id}/kbis-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("pro-documents").upload(path, file, { upsert: true });
    if (uploadError) {
      toast.error("Envoi impossible", { description: uploadError.message });
      setUploading(false);
      return;
    }
    const { data: urlData } = supabase.storage.from("pro-documents").getPublicUrl(path);
    const payload = {
      kbis_url: urlData.publicUrl,
      kbis_verification_status: "pending",
      ...(rawSiret.length === 14 ? { siret: rawSiret } : {}),
    };
    const { error: updateError } = await supabase.from("companies").update(payload).eq("id", company.id);
    if (updateError) {
      toast.error("Erreur lors de la mise à jour", { description: updateError.message });
    } else {
      toast.success("K-BIS envoyé", { description: "Il sera vérifié par notre équipe." });
      onUpdate(payload);
    }
    setUploading(false);
  }

  return (
    <DocCard doc={doc}>
      {doc.status === "rejected" && <RejectionReason reason={company.reasons?.kbis_rejection_reason} />}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="siret">Numéro SIRET</Label>
          <Input
            id="siret"
            value={siret}
            onChange={(e) => setSiret(formatSiret(e.target.value))}
            placeholder="000 000 000 00000"
            disabled={isVerified}
            inputMode="numeric"
            className="tabular-nums"
            maxLength={17}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {doc.url && (
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => openStorageFile(doc.url, "Extrait K-BIS")}
            >
              <Eye className="mr-1.5 size-4" aria-hidden="true" />
              Voir
            </Button>
          )}
          {!isVerified && (
            <>
              <input
                type="file"
                accept="application/pdf,image/*"
                ref={inputRef}
                className="sr-only"
                tabIndex={-1}
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant={doc.url && doc.status !== "rejected" ? "outline" : "default"}
                className="rounded-full"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="mr-1.5 size-4" aria-hidden="true" />
                )}
                {uploading
                  ? "Envoi…"
                  : doc.status === "rejected"
                    ? "Renvoyer"
                    : doc.url
                      ? "Remplacer"
                      : "Envoyer le K-BIS"}
              </Button>
            </>
          )}
        </div>
      </div>
      {isVerified && (
        <p className="flex items-center gap-1.5 text-muted-foreground text-xs">
          <BadgeCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          Document et SIRET validés : contactez le support pour les modifier.
        </p>
      )}
    </DocCard>
  );
}

/** Aperçu d'une signature ou d'un tampon (bucket privé, lien temporaire). */
function DocPreview({ doc }) {
  const signedUrl = useSignedUrl(doc.url);
  const [broken, setBroken] = useState(null);
  const isBroken = broken === doc.url;
  if (!doc.url) {
    return (
      <span className="flex h-24 w-full shrink-0 items-center justify-center rounded-xl border-2 border-border/70 border-dashed text-muted-foreground text-xs sm:w-52">
        Pas encore {doc.key === "stamp" ? "ajouté" : "créée"}
      </span>
    );
  }
  return (
    <span className="flex h-24 w-full shrink-0 items-center justify-center rounded-xl border border-border/60 bg-white p-2 sm:w-52">
      {signedUrl && !isBroken ? (
        // biome-ignore lint/performance/noImgElement: lien signé temporaire, petite taille
        <img
          src={signedUrl}
          alt={doc.title}
          onError={() => setBroken(doc.url)}
          className="max-h-full max-w-full object-contain"
        />
      ) : isBroken ? (
        <span className="text-muted-foreground text-xs">Aperçu indisponible</span>
      ) : (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
      )}
    </span>
  );
}

/** Note sous l'aperçu : icône + texte. */
function DocNote({ icon: Icon, tone, children }) {
  return (
    <p className="flex items-start gap-2 text-muted-foreground text-sm leading-relaxed">
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "verified" && "text-emerald-600 dark:text-emerald-400",
          tone === "pending" && "text-amber-600 dark:text-amber-400",
          tone === "rejected" && "text-red-600 dark:text-red-400",
        )}
        aria-hidden="true"
      />
      <span>{children}</span>
    </p>
  );
}

const LOCKED_TEXT = {
  signature: "Signature validée : elle est apposée sur vos contrats et ne peut plus être modifiée.",
  stamp: "Tampon validé : il est apposé sur vos contrats et ne peut plus être modifié.",
};

/** Signature : créée et modifiée dans l'app uniquement (signature manuscrite au doigt). */
/** Motif du refus saisi par l'équipe WeSafe. */
function RejectionReason({ reason }) {
  if (!reason) return null;
  return (
    <p className="rounded-xl bg-red-500/8 p-3 text-red-700 text-sm dark:text-red-300">
      <span className="font-medium">Motif du refus : </span>
      {reason}
    </p>
  );
}

function SignatureCard({ doc, reason }) {
  return (
    <DocCard doc={doc}>
      {doc.status === "rejected" && <RejectionReason reason={reason} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <DocPreview doc={doc} />
        {doc.status === "verified" ? (
          <DocNote icon={Lock} tone="verified">
            {LOCKED_TEXT.signature}
          </DocNote>
        ) : (
          <DocNote icon={Smartphone} tone={doc.status}>
            {doc.status === "rejected"
              ? "Refusée : refaites-la dans l'app WeSafe, depuis l'accueil de votre entreprise."
              : doc.status === "pending"
                ? "En cours de vérification par l'équipe. Pour la refaire avant validation, passez par l'app WeSafe."
                : "La signature manuscrite se fait dans l'app WeSafe, depuis l'accueil de votre entreprise (« Complétez votre profil »)."}
          </DocNote>
        )}
      </div>
    </DocCard>
  );
}

/** Tampon : photo envoyée depuis le site (ou l'app), modifiable tant qu'il n'est pas validé. */
function StampCard({ company, doc, onUpdate }) {
  const [open, setOpen] = useState(false);
  const locked = doc.status === "verified";
  return (
    <DocCard doc={doc}>
      {doc.status === "rejected" && <RejectionReason reason={company.reasons?.stamp_rejection_reason} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <DocPreview doc={doc} />
        <div className="flex min-w-0 flex-col items-start gap-3">
          {locked ? (
            <DocNote icon={Lock} tone="verified">
              {LOCKED_TEXT.stamp}
            </DocNote>
          ) : (
            <>
              <DocNote icon={doc.status === "pending" ? Clock : Info} tone={doc.status}>
                {doc.status === "rejected"
                  ? "Refusé : envoyez une nouvelle photo, nette et bien éclairée."
                  : doc.status === "pending"
                    ? "Notre équipe vérifie votre tampon. Vous pouvez encore le remplacer avant sa validation."
                    : "Une photo de votre tampon sur une feuille blanche : vous recadrez, réglez le contraste, c'est prêt. Une fois validé, il ne pourra plus être modifié."}
              </DocNote>
              <Button
                type="button"
                variant={doc.url && doc.status !== "rejected" ? "outline" : "default"}
                className="rounded-full"
                onClick={() => setOpen(true)}
              >
                <Stamp className="mr-1.5 size-4" aria-hidden="true" />
                {doc.status === "rejected"
                  ? "Envoyer un nouveau tampon"
                  : doc.url
                    ? "Remplacer le tampon"
                    : "Ajouter le tampon"}
              </Button>
            </>
          )}
        </div>
      </div>
      {!locked && <StampDialog open={open} onOpenChange={setOpen} companyId={company.id} onUploaded={onUpdate} />}
    </DocCard>
  );
}

export default function CompanyDocumentsPage() {
  const [company, setCompany] = useState(undefined);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setCompany(null);
      const [{ data }, { data: reasons }] = await Promise.all([
        supabase.from("companies").select("*").eq("id", user.id).maybeSingle(),
        // Motifs des refus de l'équipe (migration 20270202090000 de l'app ; absente = pas de motif)
        supabase
          .from("company_review_reasons")
          .select("*")
          .eq("id", user.id)
          .maybeSingle(),
      ]);
      setCompany(data ? { ...data, reasons: reasons ?? {} } : null);
    })();
  }, []);

  if (company === undefined) return <PageSkeleton />;
  if (!company) return <EmptyState icon={FileText} title="Entreprise introuvable" />;

  const docs = companyDocuments(company);
  const verified = docs.filter((d) => d.status === "verified").length;
  const complete = verified === docs.length;
  const banner = companyBanner(company);
  const [kbis, signature, stamp] = docs;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mes documents"
        description="Les justificatifs de votre entreprise, vérifiés par l'équipe WeSafe."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/dashboard/company">Mon entreprise</Link>
          </Button>
        }
      />

      {banner && <StatusBanner banner={banner} />}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <KbisCard company={company} doc={kbis} onUpdate={(p) => setCompany((c) => ({ ...c, ...p }))} />
          <SignatureCard doc={signature} reason={company.reasons?.signature_rejection_reason} />
          <StampCard company={company} doc={stamp} onUpdate={(p) => setCompany((c) => ({ ...c, ...p }))} />
        </div>

        <aside className="order-first flex flex-col gap-4 lg:sticky lg:top-24 lg:order-none">
          <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-semibold tracking-[-0.01em]">{complete ? "Dossier complet" : "Votre dossier"}</h2>
                <p className="text-muted-foreground text-sm">
                  {verified} document{verified > 1 ? "s" : ""} vérifié{verified > 1 ? "s" : ""} sur {docs.length}
                </p>
              </div>
              <span
                className={cn(
                  "font-semibold text-[1.75rem] tabular-nums leading-none tracking-[-0.02em]",
                  complete ? "text-emerald-600 dark:text-emerald-400" : "text-primary",
                )}
              >
                {Math.round((verified / docs.length) * 100)} %
              </span>
            </div>
            <Meter value={verified} max={docs.length} label="Documents vérifiés" goal />
            <ul className="-mx-2 flex flex-col">
              {docs.map((d) => (
                <li key={d.key}>
                  <a
                    href={`#${d.key}`}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <StateMark status={d.status} />
                    <span className={cn("flex-1", d.status === "verified" && "text-muted-foreground")}>{d.short}</span>
                    <span className="text-muted-foreground text-xs">{DOC_STATUS[d.status].label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl bg-muted/50 p-4 text-sm">
            <h2 className="font-semibold">À quoi servent-ils ?</h2>
            <ul className="mt-2 flex flex-col gap-2 text-muted-foreground leading-relaxed">
              <li>
                <span className="font-medium text-foreground">K-BIS :</span> notre équipe le vérifie pour activer votre
                compte et vous laisser publier.
              </li>
              <li>
                <span className="font-medium text-foreground">Signature et tampon :</span> ils figurent sur les contrats
                générés avec la formule Premium. Une fois validés, ils ne peuvent plus être modifiés.
              </li>
              <li>
                <span className="font-medium text-foreground">Où les faire ?</span> Le tampon s'envoie ici ou dans l'app
                ; la signature manuscrite se fait dans l'app WeSafe.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
