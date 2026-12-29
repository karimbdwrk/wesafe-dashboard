"use client";

import { useId, useState } from "react";

import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ToggleChip } from "@/app/(main)/dashboard/_components/space-ui";
import { AddressField } from "@/app/(main)/dashboard/centre/_components/address-field";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  createMyCandidateProfile,
  DRIVING_LICENSE_OPTIONS,
  GENDER_OPTIONS,
  isPhoneTaken,
  LANGUAGE_OPTIONS,
} from "@/lib/candidate/profile";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { setUserRoleCookie } from "@/lib/supabase/user-role";
import { formatInput, formatName } from "@/lib/text-case";

import {
  BackButton,
  EmailStep,
  OtpStep,
  PasswordFields,
  passwordError,
  StepHeader,
  useSignupOtp,
} from "./signup-steps";

const Optional = () => <span className="font-normal text-muted-foreground">(facultatif)</span>;

const EMPTY = {
  firstname: "",
  lastname: "",
  birthday: "",
  gender: "",
  phone: "",
  height: "",
  weight: "",
  driving_licenses: [],
  languages: [],
  is_beginner: false,
  // Alertes de recyclage proposées cochées (désactivables dans les réglages)
  recycling_alerts: true,
};

/**
 * Inscription d'un candidat (5 étapes) : email, code, identité, adresse et
 * profil, mot de passe. Miroir de wesafe-app/app/createprofile.jsx (profil
 * « pending », email de bienvenue). Le profil est validé AVANT la création du
 * compte ; si son insertion échoue ensuite, on ne refait que le profil.
 */
export function CandidateRegistration({ onBack }) {
  const router = useRouter();
  const signup = useSignupOtp();
  const beginnerId = useId();
  const recyclingId = useId();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [address, setAddress] = useState(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  // Compte déjà créé lors d'un essai précédent : on ne refait que le profil.
  const [userId, setUserId] = useState(null);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = (key, value) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));

  const phoneDigits = form.phone.replace(/\D/g, "");
  const today = new Date().toISOString().slice(0, 10);

  const identityError = !form.firstname.trim()
    ? "Indiquez votre prénom."
    : !form.lastname.trim()
      ? "Indiquez votre nom."
      : form.birthday && form.birthday >= today
        ? "Vérifiez votre date de naissance."
        : phoneDigits && !/^0[67]\d{8}$/.test(phoneDigits)
          ? "Saisissez un numéro de mobile (06 ou 07)."
          : null;

  function profileError() {
    for (const [key, label, min, max] of [
      ["height", "La taille", 100, 250],
      ["weight", "Le poids", 30, 250],
    ]) {
      const n = Number(form[key].replace(",", "."));
      if (form[key] && (Number.isNaN(n) || n < min || n > max)) return `${label} doit être entre ${min} et ${max}.`;
    }
    return null;
  }

  async function handleCreate(e) {
    e.preventDefault();
    const pwdError = userId ? null : passwordError(password, confirm);
    if (pwdError) return toast.error(pwdError);

    setLoading(true);
    try {
      let id = userId;
      if (!id) {
        const { data, error } = await supabase.auth.signUp({ email: signup.email, password });
        if (error) throw error;
        if (!data.session) throw new Error("Session introuvable après l'inscription. Connectez-vous pour continuer.");
        id = data.user.id;
        setUserId(id);
      }

      if (phoneDigits && (await isPhoneTaken(id, phoneDigits))) {
        setStep(3);
        return toast.error("Ce numéro est déjà utilisé par un autre compte. Modifiez-le ou laissez-le vide.");
      }

      await createMyCandidateProfile({ userId: id, email: signup.email, form, address });
      logActivity(id, "create_profile");
      setUserRoleCookie("candidate");
      toast.success("Bienvenue sur WeSafe !", {
        description: "Ajoutez vos documents pour faire vérifier votre profil et postuler.",
      });
      router.push("/dashboard/candidat/documents");
    } catch (err) {
      toast.error(err?.message ?? "Impossible de créer votre profil. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Une fois le compte créé, on ne revient plus aux étapes email/code */}
      {(!userId || step > 3) && <BackButton onClick={step === 1 ? onBack : () => setStep((s) => s - 1)} />}

      {step === 1 && (
        <EmailStep signup={signup} label="Votre e-mail" placeholder="vous@exemple.fr" onDone={() => setStep(2)} />
      )}

      {step === 2 && <OtpStep signup={signup} onDone={() => setStep(3)} onResend={() => setStep(1)} />}

      {step === 3 && (
        <>
          <StepHeader title="Qui êtes-vous ?">Ces informations figurent sur votre profil et vos contrats.</StepHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (identityError) toast.error(identityError);
              else setStep(4);
            }}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="firstname">Prénom</Label>
                <Input
                  id="firstname"
                  autoComplete="given-name"
                  autoCapitalize="words"
                  value={form.firstname}
                  onChange={(e) => formatInput(e, formatName, set("firstname"))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastname">Nom</Label>
                <Input
                  id="lastname"
                  autoComplete="family-name"
                  autoCapitalize="words"
                  value={form.lastname}
                  onChange={(e) => formatInput(e, formatName, set("lastname"))}
                  required
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="birthday">
                  Date de naissance <Optional />
                </Label>
                <Input
                  id="birthday"
                  type="date"
                  autoComplete="bday"
                  max={today}
                  value={form.birthday}
                  onChange={(e) => set("birthday")(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gender">
                  Genre <Optional />
                </Label>
                <Select value={form.gender} onValueChange={set("gender")}>
                  <SelectTrigger id="gender" className="w-full">
                    <SelectValue placeholder="Choisir" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDER_OPTIONS.map((g) => (
                      <SelectItem key={g.value} value={g.value}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">
                Mobile <Optional />
              </Label>
              <PhoneInput
                id="phone"
                autoComplete="tel"
                placeholder="06 12 34 56 78"
                value={form.phone}
                onChange={set("phone")}
              />
              <p className="text-muted-foreground text-xs">Les recruteurs vous joignent sur ce numéro.</p>
            </div>
            <Button type="submit" className="w-full">
              Continuer
            </Button>
          </form>
        </>
      )}

      {step === 4 && (
        <>
          <StepHeader title="Votre profil">
            Pour vous proposer des missions près de chez vous. Tout se modifie plus tard.
          </StepHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const err = profileError();
              if (err) toast.error(err);
              else setStep(5);
            }}
            className="space-y-5"
            noValidate
          >
            <AddressField value={address} onChange={setAddress} />

            <div className="flex items-start justify-between gap-4 rounded-xl border p-3.5">
              <div className="min-w-0">
                <Label htmlFor={beginnerId} className="font-medium text-[0.9375rem]">
                  Je débute dans la sécurité
                </Label>
                <p className="mt-0.5 text-muted-foreground text-xs leading-relaxed">
                  Pas encore de carte professionnelle ni de diplôme : réservez une formation pour démarrer, puis
                  postulez une fois votre carte ajoutée.
                </p>
              </div>
              <Switch
                id={beginnerId}
                checked={form.is_beginner}
                onCheckedChange={set("is_beginner")}
                className="mt-0.5"
              />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-xl border p-3.5">
              <div className="min-w-0">
                <Label htmlFor={recyclingId} className="font-medium text-[0.9375rem]">
                  Me prévenir avant l'expiration de mes cartes
                </Label>
                <p className="mt-0.5 text-muted-foreground text-xs leading-relaxed">
                  Quand une carte CNAPS, un SSIAP ou un SST arrive à échéance, WeSafe vous signale les sessions de
                  recyclage ouvertes dans votre région. Aucun centre ne reçoit vos coordonnées. Désactivable à tout
                  moment dans les réglages.
                </p>
              </div>
              <Switch
                id={recyclingId}
                checked={form.recycling_alerts}
                onCheckedChange={set("recycling_alerts")}
                className="mt-0.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="height">
                  Taille (cm) <Optional />
                </Label>
                <Input
                  id="height"
                  inputMode="numeric"
                  value={form.height}
                  onChange={(e) => set("height")(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="weight">
                  Poids (kg) <Optional />
                </Label>
                <Input
                  id="weight"
                  inputMode="numeric"
                  value={form.weight}
                  onChange={(e) => set("weight")(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
                />
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-2 font-medium text-sm">
                Permis de conduire <Optional />
              </legend>
              <div className="flex flex-wrap gap-2">
                {DRIVING_LICENSE_OPTIONS.map((dl) => (
                  <ToggleChip
                    key={dl.value}
                    pressed={form.driving_licenses.includes(dl.value)}
                    onToggle={() => toggle("driving_licenses", dl.value)}
                  >
                    <span title={dl.title}>{dl.label}</span>
                  </ToggleChip>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="mb-2 font-medium text-sm">
                Langues parlées <Optional />
              </legend>
              <div className="flex flex-wrap gap-2">
                {LANGUAGE_OPTIONS.map((l) => (
                  <ToggleChip
                    key={l.value}
                    pressed={form.languages.includes(l.value)}
                    onToggle={() => toggle("languages", l.value)}
                  >
                    {l.label}
                  </ToggleChip>
                ))}
              </div>
            </fieldset>

            <Button type="submit" className="w-full">
              Continuer
            </Button>
          </form>
        </>
      )}

      {step === 5 && (
        <>
          <StepHeader title={userId ? "Finaliser votre profil" : "Créer votre compte"}>
            {userId
              ? "Votre compte est créé. Réessayez d'enregistrer votre profil."
              : "Plus qu'une étape pour rejoindre WeSafe. Gratuit pour les candidats."}
          </StepHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            {!userId && (
              <PasswordFields password={password} setPassword={setPassword} confirm={confirm} setConfirm={setConfirm} />
            )}
            <p className="text-muted-foreground text-xs leading-relaxed">
              Votre profil sera vérifié par l'équipe WeSafe une fois votre pièce d'identité et vos documents (carte
              professionnelle, diplômes) envoyés. Vous pourrez alors postuler aux offres.
            </p>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 size-4 animate-spin" />}
              {userId ? "Enregistrer mon profil" : "Créer mon compte"}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
