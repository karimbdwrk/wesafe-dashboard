"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ExternalLink, LifeBuoy, Loader2, Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FormSection, PageHeader, PageSkeleton, Segmented } from "@/app/(main)/dashboard/_components/space-ui";
import { PasswordChecklist } from "@/components/password-checklist";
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
import { isDemoEmail, isDemoId } from "@/lib/demo";
import { passwordError } from "@/lib/password-rules";
import { persistPreference } from "@/lib/preferences/preferences-storage";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie, detectUserRole } from "@/lib/supabase/user-role";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

const SUPPORT_EMAIL = "support@wesafeapp.fr";

// Table qui porte les préférences selon le compte (comme l'écran Paramètres de l'app).
const PREFS_TABLE = { candidate: "profiles", company: "companies", center: "training_centers" };

// Rôle attendu par la fonction delete-account-notification (celui de l'app).
const APP_ROLE = { candidate: "candidat", company: "pro", center: "center" };

/** Ligne de réglage : libellé et explication à gauche, interrupteur à droite. */
function SwitchRow({ id, label, description, checked, onChange, disabled }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="font-medium text-[0.9375rem]">
          {label}
        </Label>
        {description && <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5" />
    </div>
  );
}

/**
 * Réglages du compte (entreprise, centre, candidat ; admins : apparence et mot de passe).
 * Miroir de wesafe-app/app/settings.jsx : les préférences sont les mêmes colonnes,
 * un réglage changé dans l'app vaut sur le site et inversement.
 */
export default function SettingsPage() {
  const router = useRouter();
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);

  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  // null = indisponible (compte de démo, RPC absente) : la section est masquée
  const [newsletter, setNewsletter] = useState(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    async function init() {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) return setLoading(false);
      setUser(authUser);
      const detected = await detectUserRole(authUser.id);
      setRole(detected);

      const table = PREFS_TABLE[detected];
      if (table) {
        const columns =
          detected === "candidate"
            ? "push_notifications, email_notifications, is_public"
            : "push_notifications, email_notifications";
        const { data } = await supabase.from(table).select(columns).eq("id", authUser.id).maybeSingle();
        const next = {
          push_notifications: data?.push_notifications ?? true,
          email_notifications: data?.email_notifications ?? true,
          is_public: !!data?.is_public,
        };
        if (detected === "candidate") {
          // Requête à part, comme dans l'app : un échec ne doit pas bloquer les autres réglages
          const { data: recycling, error } = await supabase
            .from("profiles")
            .select("recycling_alerts")
            .eq("id", authUser.id)
            .maybeSingle();
          next.recycling_alerts = error ? null : !!recycling?.recycling_alerts;
        }
        setPrefs(next);
      }
      // Newsletter : adresse du compte (RPC, la table n'est lisible que par les admins)
      const { data: subscribed, error: newsletterError } = await supabase.rpc("my_newsletter_subscription");
      setNewsletter(newsletterError || subscribed === null ? null : !!subscribed);
      setLoading(false);
    }
    init();
  }, []);

  if (loading) return <PageSkeleton />;

  const table = PREFS_TABLE[role];
  const isDemo = isDemoId(user?.id) || isDemoEmail(user?.email);

  async function updatePref(key, value) {
    const previous = prefs[key];
    setPrefs((p) => ({ ...p, [key]: value }));
    setSavingKey(key);
    const { error } = await supabase
      .from(table)
      .update({ [key]: value })
      .eq("id", user.id);
    setSavingKey(null);
    if (error) {
      setPrefs((p) => ({ ...p, [key]: previous }));
      return toast.error("Réglage non enregistré", { description: error.message });
    }
    toast.success("Réglage enregistré.");
  }

  async function toggleNewsletter(value) {
    setNewsletter(value);
    setSavingKey("newsletter");
    const { error } = await supabase.rpc("set_newsletter_subscription", { p_subscribed: value });
    setSavingKey(null);
    if (error) {
      setNewsletter(!value);
      return toast.error("Réglage non enregistré", { description: error.message });
    }
    toast.success(value ? "Vous êtes inscrit à la newsletter." : "Vous êtes désinscrit de la newsletter.");
  }

  function changeTheme(mode) {
    setThemeMode(mode);
    persistPreference("theme_mode", mode);
  }

  const passwordInvalid = passwordError(newPassword, confirmPassword);

  async function handleChangePassword(e) {
    e.preventDefault();
    if (!currentPassword) return toast.error("Saisissez votre mot de passe actuel.");
    if (passwordInvalid) return toast.error(passwordInvalid);
    if (newPassword === currentPassword) return toast.error("Choisissez un mot de passe différent de l'actuel.");
    setPasswordSaving(true);
    // Vérifie le mot de passe actuel avant de le remplacer
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (signInError) {
      setPasswordSaving(false);
      return toast.error("Mot de passe actuel incorrect.");
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordSaving(false);
    if (error) return toast.error("Mot de passe non modifié", { description: error.message });
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    toast.success("Mot de passe modifié.", { description: "Il vaut aussi pour l'app WeSafe." });
    logActivity(user.id, "password_change");
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      // Même parcours que l'app : statut « deleted » + suppression définitive à 30 jours
      const deletionDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const now = new Date().toISOString();
      let error;
      if (role === "center") {
        ({ error } = await supabase.rpc("request_training_center_deletion"));
      } else if (role === "company") {
        ({ error } = await supabase
          .from("companies")
          .update({ company_status: "deleted", deletion_date: deletionDate, updated_at: now })
          .eq("id", user.id));
      } else {
        ({ error } = await supabase
          .from("profiles")
          .update({ profile_status: "deleted", deletion_date: deletionDate, updated_at: now })
          .eq("id", user.id));
      }
      if (error) throw error;

      // Email de confirmation (non bloquant : la suppression est déjà enregistrée)
      supabase.functions
        .invoke("delete-account-notification", { body: { email: user.email, role: APP_ROLE[role] } })
        .catch(() => null);

      await supabase.auth.signOut({ scope: "local" });
      clearUserRoleCookie();
      toast.success("Compte supprimé", {
        description: `Suppression définitive dans 30 jours. Pour l'annuler, écrivez à ${SUPPORT_EMAIL}.`,
      });
      router.replace("/");
    } catch (err) {
      setDeleting(false);
      toast.error("Suppression impossible", { description: err?.message });
    }
  }

  const canDelete = role === "candidate" || role === "company" || role === "center";

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Réglages" description="Apparence, notifications, sécurité et compte." />

      <div className="flex flex-col gap-8">
        <FormSection title="Apparence" description="Le thème du site. L'app a son propre réglage.">
          <Segmented
            label="Thème"
            value={themeMode === "dark" ? "dark" : "light"}
            onChange={changeTheme}
            options={[
              { key: "light", label: "Clair" },
              { key: "dark", label: "Sombre" },
            ]}
          />
        </FormSection>

        {prefs && (
          <FormSection
            title="Notifications"
            description={
              role === "company"
                ? "Nouvelles candidatures, messages, contrats et validation de votre compte."
                : role === "center"
                  ? "Réservations, messages, formateurs et validation de votre centre."
                  : "Candidatures, messages, contrats et formations."
            }
          >
            <SwitchRow
              id="push-notifications"
              label="Notifications push"
              description="Sur votre téléphone, dans l'app WeSafe."
              checked={prefs.push_notifications}
              onChange={(v) => updatePref("push_notifications", v)}
              disabled={savingKey === "push_notifications"}
            />
            <SwitchRow
              id="email-notifications"
              label="Notifications par e-mail"
              description={`À l'adresse ${user.email}. Les e-mails liés à la sécurité de votre compte sont toujours envoyés.`}
              checked={prefs.email_notifications}
              onChange={(v) => updatePref("email_notifications", v)}
              disabled={savingKey === "email_notifications"}
            />
          </FormSection>
        )}

        {prefs && role === "candidate" && (
          <FormSection title="Confidentialité" description="Ce que voient les visiteurs du site.">
            <SwitchRow
              id="public-profile"
              label="Profil public sur le site"
              description="Votre profil peut être consulté et partagé par un lien. Vos documents restent privés."
              checked={prefs.is_public}
              onChange={(v) => updatePref("is_public", v)}
              disabled={savingKey === "is_public"}
            />
            {prefs.is_public && (
              <Link
                href={`/profile/${user.id}`}
                target="_blank"
                className="inline-flex w-fit items-center gap-1.5 text-primary text-sm underline-offset-4 hover:underline"
              >
                Voir mon profil public
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </FormSection>
        )}

        {prefs && role === "candidate" && prefs.recycling_alerts !== null && (
          <FormSection title="Formations">
            <SwitchRow
              id="recycling-alerts"
              label="Alertes de recyclage"
              description="Prévenu avant l'expiration de vos cartes et diplômes, avec les sessions de recyclage proches."
              checked={prefs.recycling_alerts}
              onChange={(v) => updatePref("recycling_alerts", v)}
              disabled={savingKey === "recycling_alerts"}
            />
          </FormSection>
        )}

        {newsletter !== null && (
          <FormSection title="Newsletter">
            <SwitchRow
              id="newsletter"
              label="Recevoir la newsletter"
              description="Les actualités de WeSafe par e-mail. Désinscription possible à tout moment, ici ou depuis chaque e-mail."
              checked={newsletter}
              onChange={toggleNewsletter}
              disabled={savingKey === "newsletter"}
            />
          </FormSection>
        )}

        <FormSection title="Mot de passe" description="Le même pour le site et l'app WeSafe.">
          {isDemo ? (
            <p className="text-muted-foreground text-sm">
              Le mot de passe d'un compte de démonstration ne se modifie pas.
            </p>
          ) : (
            <form onSubmit={handleChangePassword} className="flex flex-col gap-4" noValidate>
              {/* Champ caché : aide les gestionnaires de mots de passe à associer le compte */}
              <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
              <div className="flex flex-col gap-1.5 sm:max-w-sm">
                <Label htmlFor="current-password">Mot de passe actuel</Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-password">Nouveau mot de passe</Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    aria-describedby="password-rules"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="confirm-password">Confirmer</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>
              {newPassword && <PasswordChecklist id="password-rules" password={newPassword} />}
              <Button
                type="submit"
                className="w-fit rounded-full"
                disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword}
              >
                {passwordSaving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
                Modifier le mot de passe
              </Button>
            </form>
          )}
        </FormSection>

        <FormSection title="Aide et support" description="Une question sur votre compte ou un paiement ?">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full" asChild>
              <Link href="/contact">
                <LifeBuoy className="mr-1.5 size-4" aria-hidden="true" />
                Nous contacter
              </Link>
            </Button>
            <Button variant="outline" className="rounded-full" asChild>
              <a href={`mailto:${SUPPORT_EMAIL}`}>
                <Mail className="mr-1.5 size-4" aria-hidden="true" />
                {SUPPORT_EMAIL}
              </a>
            </Button>
          </div>
        </FormSection>

        {canDelete && (
          <FormSection
            title="Supprimer mon compte"
            description="Le compte est désactivé tout de suite, puis supprimé définitivement après 30 jours."
          >
            {isDemo ? (
              <p className="text-muted-foreground text-sm">Un compte de démonstration ne se supprime pas.</p>
            ) : (
              <>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  {role === "company"
                    ? "Vos offres ne sont plus visibles et vous ne pouvez plus vous connecter. "
                    : role === "center"
                      ? "Vos formations ne sont plus visibles et vous ne pouvez plus vous connecter. "
                      : "Votre profil n'est plus visible et vous ne pouvez plus vous connecter."}
                  {role !== "candidate" && (
                    <>
                      Un abonnement en cours n&apos;est pas résilié par la suppression : résiliez-le d&apos;abord depuis{" "}
                      <Link
                        href={role === "center" ? "/dashboard/abonnement-centre" : "/dashboard/billing"}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {role === "center" ? "Abonnement" : "Facturation"}
                      </Link>
                      .
                    </>
                  )}
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  className="w-fit rounded-full"
                  onClick={() => {
                    setDeleteConfirm("");
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
                  Supprimer mon compte
                </Button>
              </>
            )}
          </FormSection>
        )}
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={(open) => !deleting && setDeleteOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer votre compte ?</AlertDialogTitle>
            <AlertDialogDescription>
              Votre compte est désactivé tout de suite et supprimé définitivement dans 30 jours. Pour l&apos;annuler
              d&apos;ici là, écrivez à {SUPPORT_EMAIL}. Tapez <strong>SUPPRIMER</strong> pour confirmer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            aria-label="Tapez SUPPRIMER pour confirmer"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="SUPPRIMER"
            autoComplete="off"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting || deleteConfirm.trim().toUpperCase() !== "SUPPRIMER"}
              onClick={handleDelete}
            >
              {deleting && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />}
              Supprimer définitivement
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
