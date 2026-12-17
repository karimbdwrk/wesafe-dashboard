"use client";

import { useCallback, useEffect, useState } from "react";

import {
  Building2,
  Check,
  Copy,
  GraduationCap,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  User,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { APPSTORE_URL, PLAYSTORE_URL } from "@/components/app-store-badges";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getWithAuth, postWithAuth } from "@/lib/supabase/auth-fetch";
import { cn } from "@/lib/utils";

import { ListGroup, PageHeader, PageSkeleton, Stat, Surface } from "../_components/space-ui";

/**
 * Bac à sable de démonstration (super admin) : activer / désactiver la démo,
 * réinitialiser les données, mot de passe commun et message à envoyer aux
 * prospects. Toute la logique est en base (via /api/admin/demo).
 */

const SITE_LOGIN = "https://wesafeapp.fr/auth/login";

const KINDS = {
  candidate: { label: "Candidat", icon: User, who: "Nicolas Dupont, agent de sécurité à Paris" },
  company: { label: "Entreprise", icon: Building2, who: "Vigilis Sécurité, offre Premium" },
  center: { label: "Centre de formation", icon: GraduationCap, who: "Institut Horizon Sécurité, offre Premium" },
};

const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

/** Mot de passe lisible : 3 syllabes + 2 chiffres + symbole (ex. Tavori-48!). */
function generatePassword() {
  const c = "bcdfghjklmnprstvz";
  const v = "aeiou";
  const pick = (s) => s[Math.floor(Math.random() * s.length)];
  const word = Array.from({ length: 3 }, () => pick(c) + pick(v)).join("");
  return `${word[0].toUpperCase()}${word.slice(1)}-${Math.floor(10 + Math.random() * 90)}!`;
}

function useCopy() {
  const [copied, setCopied] = useState(null);
  const copy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500);
    } catch {
      toast.error("Copie impossible");
    }
  };
  return { copied, copy };
}

function inviteText(accounts, password) {
  const lines = accounts.map((a) => `- ${KINDS[a.kind]?.label ?? a.kind} : ${a.email}`);
  return [
    "Bonjour,",
    "",
    "Voici vos accès à la démonstration de WeSafe. Les données sont fictives : vous pouvez tout essayer sans risque.",
    "",
    "Comptes (même mot de passe pour les trois) :",
    ...lines,
    `Mot de passe : ${password || "<mot de passe>"}`,
    "",
    `Sur le site : ${SITE_LOGIN}`,
    `Application iPhone : ${APPSTORE_URL}`,
    `Application Android : ${PLAYSTORE_URL}`,
    "",
    "La démo est remise à zéro chaque nuit. Les paiements y sont désactivés.",
    "",
    "Bonne découverte,",
    "L'équipe WeSafe",
  ].join("\n");
}

export default function DemoPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [password, setPassword] = useState("");
  // Mot de passe connu seulement juste après l'avoir défini (la base ne garde que le hash)
  const [knownPassword, setKnownPassword] = useState("");
  const { copied, copy } = useCopy();

  const load = useCallback(async () => {
    const res = await getWithAuth("/api/admin/demo");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Chargement impossible.");
      return;
    }
    setError(null);
    setData(json);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, extra = {}, success) => {
    setBusy(action);
    try {
      const res = await postWithAuth("/api/admin/demo", { action, ...extra });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Action impossible.");
      setData(json);
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const toggle = (enabled) =>
    run(enabled ? "enable" : "disable", {}, enabled ? "Démo activée" : "Démo désactivée : comptes bloqués");

  const savePassword = async (e) => {
    e.preventDefault();
    const value = password.trim();
    if (value.length < 8) {
      toast.error("Au moins 8 caractères.");
      return;
    }
    if (await run("password", { password: value }, "Mot de passe des comptes de démo modifié")) {
      setKnownPassword(value);
      setPassword("");
    }
  };

  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-10">
        <PageHeader title="Démo" />
        <Surface>
          <p className="text-muted-foreground text-sm">{error}</p>
        </Surface>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const enabled = !!data.enabled;
  const counts = data.counts ?? {};
  const accounts = data.accounts ?? [];
  const message = inviteText(accounts, knownPassword);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-10">
      <PageHeader
        title="Démo"
        description="Comptes et données fictifs pour faire tester le site et l'app à des prospects. La démo est étanche : les vrais utilisateurs ne la voient pas, et les comptes de démo ne voient aucune vraie donnée."
      />

      {/* État */}
      <Surface>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 gap-3.5">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full",
                enabled ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground",
              )}
            >
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{enabled ? "Démo activée" : "Démo désactivée"}</p>
              <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">
                {enabled
                  ? "Les prospects peuvent se connecter avec les comptes de démo. Remise à zéro chaque nuit à 4 h."
                  : "Comptes de démo bloqués et données masquées. Les données sont conservées : réactivez quand vous voulez."}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-1">
            {busy === "enable" || busy === "disable" ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : null}
            <Switch
              checked={enabled}
              onCheckedChange={toggle}
              disabled={!!busy}
              aria-label={enabled ? "Désactiver la démo" : "Activer la démo"}
            />
          </div>
        </div>
      </Surface>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Offres" value={counts.jobs ?? 0} />
        <Stat label="Candidatures" value={counts.applications ?? 0} />
        <Stat label="Formations" value={counts.trainings ?? 0} />
        <Stat label="Réservations" value={counts.bookings ?? 0} />
      </div>

      {/* Comptes */}
      <Surface
        title="Comptes de connexion"
        description="Les mêmes comptes servent sur le site et dans l'app. Les autres profils de la démo (candidats, entreprises) sont des figurants sans accès."
      >
        <ListGroup>
          {accounts.map((a) => {
            const kind = KINDS[a.kind] ?? { label: a.kind, icon: User };
            const Icon = kind.icon;
            return (
              <li key={a.id} className="flex items-center gap-3.5 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-sm">{a.email}</p>
                  <p className="truncate text-muted-foreground text-xs">
                    {kind.label}
                    {kind.who ? ` · ${kind.who}` : ""}
                    {a.last_sign_in_at ? ` · dernière connexion le ${dateTime(a.last_sign_in_at)}` : ""}
                    {a.exists === false ? " · compte absent, recréé à la réinitialisation" : ""}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => copy(a.id, a.email)}
                  aria-label={`Copier ${a.email}`}
                >
                  {copied === a.id ? <Check className="size-4" /> : <Copy className="size-4" />}
                </Button>
              </li>
            );
          })}
        </ListGroup>

        <form onSubmit={savePassword} className="mt-5 flex flex-col gap-2">
          <Label htmlFor="demo-password" className="flex items-center gap-1.5">
            <KeyRound className="size-3.5" aria-hidden="true" />
            Mot de passe commun
          </Label>
          <p className="text-muted-foreground text-xs">
            {data.password_set
              ? `Défini le ${dateTime(data.password_updated_at)}. Changez-le quand un prospect n'a plus besoin d'accès.`
              : "Pas encore défini depuis le site : les comptes gardent le mot de passe choisi lors de leur création."}{" "}
            Il est remis à chaque réinitialisation, même si un prospect l'a modifié.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="demo-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nouveau mot de passe (8 caractères min.)"
              autoComplete="off"
              className="sm:max-w-xs"
            />
            <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
              <Wand2 className="size-4" aria-hidden="true" />
              Générer
            </Button>
            <Button type="submit" disabled={busy === "password" || password.trim().length < 8}>
              {busy === "password" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Enregistrer
            </Button>
          </div>
        </form>
      </Surface>

      {/* Message prospect */}
      <Surface
        title="Message à envoyer au prospect"
        description={
          knownPassword
            ? "Prêt à copier, avec le mot de passe que vous venez de définir."
            : "Le mot de passe n'est connu qu'au moment où vous le définissez : remplacez <mot de passe>, ou définissez-en un nouveau ci-dessus."
        }
        action={
          <Button variant="outline" size="sm" onClick={() => copy("message", message)}>
            {copied === "message" ? <Check className="size-4" /> : <Copy className="size-4" />}
            Copier
          </Button>
        }
      >
        <Textarea readOnly value={message} rows={14} className="font-mono text-xs leading-relaxed" />
      </Surface>

      {/* Réinitialisation */}
      <Surface
        title="Réinitialiser la démo"
        description={`Supprime tout ce que les prospects ont créé ou modifié (offres, candidatures, messages, formations, fichiers envoyés) et remet les données d'origine, les emails et le mot de passe des comptes. ${
          data.last_reset_at ? `Dernière réinitialisation le ${dateTime(data.last_reset_at)}.` : ""
        }`}
        action={
          <Button variant="outline" size="sm" onClick={() => setConfirmReset(true)} disabled={!!busy}>
            {busy === "reset" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="size-4" aria-hidden="true" />
            )}
            Réinitialiser
          </Button>
        }
      >
        <ul className="space-y-1.5 text-muted-foreground text-sm">
          <li>• Les paiements sont refusés aux comptes de démo (aucun abonnement ni achat réel).</li>
          <li>• Aucun email de notification n'est envoyé aux comptes de démo.</li>
          <li>• Un centre de démo ne peut inviter que des adresses de démo.</li>
          <li>• Deux prospects connectés en même temps partagent les mêmes données.</li>
        </ul>
      </Surface>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Réinitialiser la démo ?</AlertDialogTitle>
            <AlertDialogDescription>
              Tout ce que les prospects ont fait sera effacé. Un prospect connecté verra les données d'origine au
              prochain rafraîchissement. Les vraies données ne sont pas touchées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <Button
              onClick={async () => {
                setConfirmReset(false);
                await run("reset", {}, "Démo réinitialisée");
              }}
            >
              Réinitialiser
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
