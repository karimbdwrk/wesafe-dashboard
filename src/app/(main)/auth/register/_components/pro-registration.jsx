"use client";

import { useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { FileText, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { AddressField } from "@/app/(main)/dashboard/centre/_components/address-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import { setUserRoleCookie } from "@/lib/supabase/user-role";
import { formatSiret } from "@/lib/training/center";

import {
  BackButton,
  EmailStep,
  OtpStep,
  PasswordFields,
  passwordError,
  StepHeader,
  useSignupOtp,
} from "./signup-steps";

// Miroir de wesafe-app/app/createcompany.jsx : mêmes informations demandées dans l'app et sur le site.
const LEGAL_FORMS = [
  { label: "SASU — SAS Unipersonnelle", value: "SASU" },
  { label: "SAS — Société par Actions Simplifiée", value: "SAS" },
  { label: "EURL — SARL Unipersonnelle", value: "EURL" },
  { label: "SARL — Société à Responsabilité Limitée", value: "SARL" },
  { label: "ME — Micro-entreprise", value: "ME" },
  { label: "EI — Entreprise Individuelle", value: "EI" },
  { label: "SA — Société Anonyme", value: "SA" },
];

const KBIS_MAX_SIZE = 10 * 1024 * 1024;

const digits = (value, max) => value.replace(/\D/g, "").slice(0, max);

/** Mobile saisi « 06 12 34 56 78 » → « +33612345678 » (format de l'app), null si vide. */
function mobileForDb(phone) {
  const d = phone.replace(/\D/g, "");
  if (d.startsWith("33") && d.length === 11) return `+${d}`;
  if (d.length === 10 && d.startsWith("0")) return `+33${d.slice(1)}`;
  return null;
}

function Optional() {
  return <span className="font-normal text-muted-foreground">(facultatif)</span>;
}

/**
 * Inscription d'une entreprise (6 étapes) : email, code, entreprise, justificatifs (SIRET, forme juridique,
 * KBIS), siège social (facultatif), mot de passe. Les informations sont vérifiées AVANT la création du compte ;
 * si l'enregistrement échoue ensuite, seul l'enregistrement de l'entreprise est refait.
 */
export function ProRegistration({ onBack }) {
  const router = useRouter();
  const signup = useSignupOtp();
  const [step, setStep] = useState(1);

  // Étape 3 — entreprise
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [legalLastname, setLegalLastname] = useState("");
  const [legalFirstname, setLegalFirstname] = useState("");
  const [description, setDescription] = useState("");

  // Étape 4 — justificatifs
  const [siret, setSiret] = useState("");
  const [legalForm, setLegalForm] = useState("");
  const [kbis, setKbis] = useState(null);
  const fileRef = useRef(null);

  // Étape 5 — siège social
  const [address, setAddress] = useState(null);
  const [complement, setComplement] = useState("");

  // Étape 6 — mot de passe
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  // Compte déjà créé lors d'un essai précédent : on ne refait que l'entreprise.
  const [userId, setUserId] = useState(null);

  const phoneDigits = phone.replace(/\D/g, "");
  const companyError = !name.trim()
    ? "Indiquez le nom de l'entreprise."
    : phoneDigits && !/^0[67]\d{8}$/.test(phoneDigits)
      ? "Indiquez un numéro de mobile (06 ou 07, 10 chiffres) ou laissez le champ vide."
      : !legalLastname.trim() || !legalFirstname.trim()
        ? "Indiquez le nom et le prénom du représentant légal."
        : !description.trim()
          ? "Ajoutez une courte description."
          : null;

  const documentsError =
    siret.length !== 14 ? "Le numéro SIRET doit comporter 14 chiffres." : !kbis ? "Ajoutez votre extrait KBIS." : null;

  function next(error, to) {
    return (e) => {
      e.preventDefault();
      if (error) toast.error(error);
      else setStep(to);
    };
  }

  function handleKbis(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast.error("Le KBIS doit être au format PDF.");
      return;
    }
    if (file.size > KBIS_MAX_SIZE) {
      toast.error("Fichier trop lourd (10 Mo maximum).");
      return;
    }
    setKbis(file);
  }

  async function uploadKbis(id) {
    const path = `${id}/kbis-${Date.now()}.pdf`;
    const { error } = await supabase.storage.from("pro-documents").upload(path, kbis, { upsert: true });
    if (error) throw error;
    return supabase.storage.from("pro-documents").getPublicUrl(path).data.publicUrl;
  }

  async function handleCreate(e) {
    e.preventDefault();
    const pwdError = userId ? null : passwordError(password, confirm);
    if (pwdError) {
      toast.error(pwdError);
      return;
    }

    setLoading(true);
    try {
      let id = userId;
      if (!id) {
        const { data, error } = await supabase.auth.signUp({
          email: signup.email,
          password,
          options: { data: { company_name: name.trim(), role: "company" } },
        });
        if (error) throw error;
        if (!data.session) throw new Error("Session introuvable après l'inscription. Connectez-vous pour continuer.");
        id = data.user.id;
        setUserId(id);
      }

      // Même contenu que l'app ; la formule est forcée à Standard en base.
      const { error: companyError } = await supabase.from("companies").insert({
        id,
        name: name.trim(),
        email: signup.email,
        phone: mobileForDb(phone),
        siret,
        ...(legalForm && { legal_form: legalForm }),
        description: description.trim(),
        legal_representative_lastname: legalLastname.trim(),
        legal_representative_firstname: legalFirstname.trim(),
        last_minute_credits: 0,
        isConfirmed: false,
        company_status: "pending",
        updated_at: new Date().toISOString(),
        // Colonnes d'adresse de `companies` (pas de département ni de coordonnées, contrairement aux centres)
        ...(address && {
          street: address.street,
          address_complement: complement.trim() || null,
          postcode: address.postcode,
          city: address.city,
        }),
      });
      if (companyError) throw companyError;

      // KBIS : non bloquant, il peut être renvoyé depuis « Mon entreprise »
      try {
        const kbisUrl = await uploadKbis(id);
        const { error } = await supabase
          .from("companies")
          .update({ kbis_url: kbisUrl, kbis_verification_status: "pending" })
          .eq("id", id);
        if (error) throw error;
      } catch (err) {
        console.error("Envoi du KBIS :", err);
        toast.error("Votre KBIS n'a pas pu être envoyé", { description: "Renvoyez-le depuis « Mon entreprise »." });
      }

      // Prévenir l'équipe WeSafe (non bloquant), comme l'app
      supabase.functions
        .invoke("send-company-validation-email", { body: { companyName: name.trim(), companyEmail: signup.email } })
        .catch((err) => console.error("Email de validation :", err));

      setUserRoleCookie("company");
      toast.success("Compte créé avec succès !", {
        description: "Notre équipe vérifie votre entreprise avant la publication d'offres.",
      });
      router.push("/dashboard");
    } catch (err) {
      toast.error(err?.message ?? "Impossible de créer l'entreprise. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Une fois le compte créé, on ne revient plus aux étapes email/code */}
      {!(userId && step <= 3) && <BackButton onClick={step === 1 ? onBack : () => setStep((s) => s - 1)} />}

      {step === 1 && (
        <EmailStep
          signup={signup}
          label="E-mail professionnel"
          placeholder="contact@votre-entreprise.fr"
          onDone={() => setStep(2)}
        />
      )}

      {step === 2 && <OtpStep signup={signup} onDone={() => setStep(3)} onResend={() => setStep(1)} />}

      {step === 3 && (
        <>
          <StepHeader title="Votre entreprise">Ces informations apparaîtront sur vos offres d'emploi.</StepHeader>

          <form onSubmit={next(companyError, 4)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="company-name">Nom de l'entreprise</Label>
              <Input
                id="company-name"
                placeholder="Sécurité Pro SAS"
                autoComplete="organization"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="company-phone">
                Mobile <Optional />
              </Label>
              <PhoneInput
                id="company-phone"
                autoComplete="tel"
                placeholder="06 12 34 56 78"
                value={phone}
                onChange={setPhone}
              />
            </div>

            <fieldset className="space-y-1.5">
              <legend className="mb-1.5 font-medium text-sm">Représentant légal</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="legal-lastname" className="font-normal text-muted-foreground text-xs">
                    Nom
                  </Label>
                  <Input
                    id="legal-lastname"
                    placeholder="Dupont"
                    autoComplete="family-name"
                    value={legalLastname}
                    onChange={(e) => setLegalLastname(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="legal-firstname" className="font-normal text-muted-foreground text-xs">
                    Prénom
                  </Label>
                  <Input
                    id="legal-firstname"
                    placeholder="Jean"
                    autoComplete="given-name"
                    value={legalFirstname}
                    onChange={(e) => setLegalFirstname(e.target.value)}
                    required
                  />
                </div>
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="company-description">Présentation</Label>
              <Textarea
                id="company-description"
                placeholder="Décrivez votre entreprise"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-describedby="company-description-hint"
                required
              />
              <p id="company-description-hint" className="text-muted-foreground text-xs">
                Activités, zones d'intervention, valeurs… Visible par les candidats.
              </p>
            </div>

            <Button type="submit" className="w-full">
              Continuer
            </Button>
          </form>
        </>
      )}

      {step === 4 && (
        <>
          <StepHeader title="Vos justificatifs">
            Notre équipe vérifie chaque entreprise avant d'activer la publication d'offres.
          </StepHeader>

          <form onSubmit={next(documentsError, 5)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="siret">SIRET</Label>
                <Input
                  id="siret"
                  inputMode="numeric"
                  placeholder="123 456 789 00012"
                  className="tabular-nums"
                  value={formatSiret(siret)}
                  onChange={(e) => setSiret(digits(e.target.value, 14))}
                  aria-describedby="siret-hint"
                  required
                />
                <p id="siret-hint" className="text-muted-foreground text-xs tabular-nums">
                  {siret.length > 0 && siret.length < 14 ? `${siret.length}/14 chiffres` : "14 chiffres"}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="legal-form">
                  Forme juridique <Optional />
                </Label>
                <Select value={legalForm} onValueChange={setLegalForm}>
                  <SelectTrigger id="legal-form" className="w-full">
                    {/* Libellé court une fois choisi : le nom complet ne tient pas dans le champ */}
                    <SelectValue placeholder="Choisir">{legalForm || undefined}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {LEGAL_FORMS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="kbis">Extrait KBIS</Label>
              <input
                ref={fileRef}
                id="kbis"
                type="file"
                accept="application/pdf"
                className="sr-only"
                onChange={handleKbis}
                aria-describedby="kbis-hint"
              />
              {kbis ? (
                <div className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                  <button type="button" onClick={() => fileRef.current?.click()} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-medium text-sm">{kbis.name}</span>
                    <span className="block text-muted-foreground text-xs">Cliquez pour remplacer</span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    onClick={() => setKbis(null)}
                    aria-label="Retirer le document"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 text-left transition-colors hover:bg-muted/60 active:bg-muted"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Upload className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-sm">Ajouter le KBIS</span>
                    <span className="block text-muted-foreground text-xs">Choisir un fichier PDF</span>
                  </span>
                </button>
              )}
              <p id="kbis-hint" className="text-muted-foreground text-xs">
                Obligatoire. Au format PDF, daté de moins de 3 mois.
              </p>
            </div>

            <Button type="submit" className="w-full">
              Continuer
            </Button>
          </form>
        </>
      )}

      {step === 5 && (
        <>
          <StepHeader title="Votre siège social">Facultatif : vous pourrez le renseigner plus tard.</StepHeader>

          <form onSubmit={next(null, 6)} className="space-y-4" noValidate>
            <AddressField
              value={address}
              onChange={setAddress}
              complement={complement}
              onComplementChange={setComplement}
            />

            <Button type="submit" className="w-full">
              {address ? "Continuer" : "Passer cette étape"}
            </Button>
          </form>
        </>
      )}

      {step === 6 && (
        <>
          <StepHeader title={userId ? "Finaliser votre entreprise" : "Créer votre compte"}>
            {userId
              ? "Votre compte est créé. Réessayez d'enregistrer votre entreprise."
              : "Plus qu'une étape pour rejoindre WeSafe."}
          </StepHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            {!userId && (
              <PasswordFields password={password} setPassword={setPassword} confirm={confirm} setConfirm={setConfirm} />
            )}

            <p className="text-muted-foreground text-xs leading-relaxed">
              Votre entreprise démarre avec la formule Standard, gratuite. Vous pourrez publier des offres une fois
              votre KBIS validé par notre équipe.
            </p>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
              {userId ? "Enregistrer mon entreprise" : "Créer mon compte"}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
