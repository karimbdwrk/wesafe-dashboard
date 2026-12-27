"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AddressField } from "@/app/(main)/dashboard/centre/_components/address-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import { setUserRoleCookie } from "@/lib/supabase/user-role";
import { capitalizeFirst, capitalizeSentences, formatInput } from "@/lib/text-case";
import { createMyCenter, formatNda, formatSiret } from "@/lib/training/center";

import {
  BackButton,
  EmailStep,
  OtpStep,
  PasswordFields,
  passwordError,
  StepHeader,
  useSignupOtp,
} from "./signup-steps";

const digits = (value, max) => value.replace(/\D/g, "").slice(0, max);

/**
 * Inscription d'un centre de formation (4 étapes) : email, code, fiche du centre,
 * mot de passe. Les informations du centre sont validées AVANT la création du
 * compte, pour ne pas laisser un compte sans rôle si la fiche est refusée.
 */
export function CenterRegistration({ onBack }) {
  const router = useRouter();
  const signup = useSignupOtp();
  const [step, setStep] = useState(1);

  const [name, setName] = useState("");
  const [siret, setSiret] = useState("");
  const [nda, setNda] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState(null);
  const [complement, setComplement] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  // Compte déjà créé lors d'un essai précédent : on ne refait que la fiche du centre.
  const [userId, setUserId] = useState(null);

  const centerError = !name.trim()
    ? "Indiquez le nom du centre."
    : siret.length !== 14
      ? "Le SIRET doit comporter 14 chiffres."
      : nda.length !== 11
        ? "Le numéro de déclaration d'activité (NDA) doit comporter 11 chiffres."
        : !address
          ? "Choisissez l'adresse du centre dans la liste de suggestions."
          : null;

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
          options: { data: { center_name: name.trim(), role: "center" } },
        });
        if (error) throw error;
        if (!data.session) throw new Error("Session introuvable après l'inscription. Connectez-vous pour continuer.");
        id = data.user.id;
        setUserId(id);
      }

      await createMyCenter({
        userId: id,
        email: signup.email,
        name,
        phone,
        website,
        description,
        siret,
        nda,
        address,
        complement,
      });

      setUserRoleCookie("center");
      toast.success("Centre créé !", { description: "Ajoutez maintenant vos documents légaux pour être vérifié." });
      router.push("/dashboard/centre/documents");
    } catch (err) {
      toast.error(err?.message ?? "Impossible de créer le centre. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Une fois le compte créé, on ne revient plus aux étapes email/code */}
      {!userId && <BackButton onClick={step === 1 ? onBack : () => setStep((s) => s - 1)} />}

      {step === 1 && (
        <EmailStep
          signup={signup}
          label="E-mail du centre"
          placeholder="contact@votre-centre.fr"
          onDone={() => setStep(2)}
        />
      )}

      {step === 2 && <OtpStep signup={signup} onDone={() => setStep(3)} onResend={() => setStep(1)} />}

      {step === 3 && (
        <>
          <StepHeader title="Votre centre de formation">
            Ces informations seront vérifiées par l'équipe WeSafe avec vos documents légaux.
          </StepHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (centerError) toast.error(centerError);
              else setStep(4);
            }}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="center-name">Nom du centre</Label>
              <Input
                id="center-name"
                placeholder="Académie Sécurité Formation"
                autoComplete="organization"
                autoCapitalize="words"
                value={name}
                onChange={(e) => formatInput(e, capitalizeFirst, setName)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="siret">SIRET</Label>
                <Input
                  id="siret"
                  inputMode="numeric"
                  placeholder="123 456 789 00012"
                  value={formatSiret(siret)}
                  onChange={(e) => setSiret(digits(e.target.value, 14))}
                  aria-describedby="siret-hint"
                  required
                />
                <p id="siret-hint" className="text-muted-foreground text-xs">
                  14 chiffres
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nda">N° de déclaration d'activité</Label>
                <Input
                  id="nda"
                  inputMode="numeric"
                  placeholder="11 75 1234567"
                  value={formatNda(nda)}
                  onChange={(e) => setNda(digits(e.target.value, 11))}
                  aria-describedby="nda-hint"
                  required
                />
                <p id="nda-hint" className="text-muted-foreground text-xs">
                  NDA, 11 chiffres
                </p>
              </div>
            </div>

            <AddressField
              value={address}
              onChange={setAddress}
              complement={complement}
              onComplementChange={setComplement}
            />

            <div className="space-y-1.5">
              <Label htmlFor="phone">
                Téléphone <span className="font-normal text-muted-foreground">(facultatif)</span>
              </Label>
              <PhoneInput
                id="phone"
                autoComplete="tel"
                placeholder="01 23 45 67 89"
                value={phone}
                onChange={setPhone}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="website">
                Site web <span className="font-normal text-muted-foreground">(facultatif)</span>
              </Label>
              <Input
                id="website"
                type="url"
                inputMode="url"
                autoComplete="url"
                placeholder="https://www.votre-centre.fr"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="center-description">
                Présentation <span className="font-normal text-muted-foreground">(facultatif)</span>
              </Label>
              <Textarea
                id="center-description"
                placeholder="Présentez votre centre en quelques lignes"
                rows={4}
                autoCapitalize="sentences"
                value={description}
                onChange={(e) => formatInput(e, capitalizeSentences, setDescription)}
                aria-describedby="center-description-hint"
              />
              <p id="center-description-hint" className="text-muted-foreground text-xs">
                Spécialités, agréments, installations… Visible par les candidats.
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
          <StepHeader title={userId ? "Finaliser votre centre" : "Créer votre compte"}>
            {userId
              ? "Votre compte est créé. Réessayez d'enregistrer la fiche du centre."
              : "Plus qu'une étape pour rejoindre WeSafe."}
          </StepHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            {!userId && (
              <PasswordFields password={password} setPassword={setPassword} confirm={confirm} setConfirm={setConfirm} />
            )}

            <p className="text-muted-foreground text-xs leading-relaxed">
              Votre centre démarre avec la formule Standard, gratuite. Il apparaîtra dans le catalogue une fois vos
              documents (NDA, K-bis, URSSAF, RC pro) validés par notre équipe.
            </p>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
              {userId ? "Enregistrer mon centre" : "Créer mon centre"}
            </Button>
          </form>

          {userId && (
            <button
              type="button"
              className="w-full text-center font-medium text-primary text-sm hover:underline"
              onClick={() => setStep(3)}
            >
              Modifier les informations du centre
            </button>
          )}
        </>
      )}
    </div>
  );
}
