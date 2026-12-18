"use client";

import { useCallback, useEffect, useState } from "react";

import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  MoreHorizontal,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  UserMinus,
  UserPlus,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizePermissions, PRESETS, permissionsSummary } from "@/lib/admin-permissions";
import { getWithAuth, postWithAuth } from "@/lib/supabase/auth-fetch";

import { EmptyState, ListGroup, PageHeader, PageSkeleton, Pill, Segmented } from "../_components/space-ui";
import { PermissionsEditor } from "./_components/permissions-editor";

/**
 * Comptes d'administration du site (super admin), via /api/admin/admins :
 * liste, création avec mot de passe provisoire, rôle, droits par rubrique, retrait de l'accès.
 *   super_admin : tout le dashboard ; admin : les rubriques et actions cochées
 *   (src/lib/admin-permissions.js, appliquées aussi en base).
 */

const LOGIN_URL = "https://wesafeapp.fr/auth/login";
const MIN_PASSWORD = 12;

const ROLES = {
  super_admin: {
    label: "Super admin",
    hint: "Accès à tout le dashboard : utilisateurs, finance, paramètres…",
    className: "bg-primary/10 text-primary",
  },
  admin: {
    label: "Admin",
    hint: "Accès limité aux rubriques et actions cochées ci-dessous.",
    className: "bg-muted text-muted-foreground",
  },
};

const ROLE_OPTIONS = [
  { key: "admin", label: ROLES.admin.label },
  { key: "super_admin", label: ROLES.super_admin.label },
];

const dateFr = (iso) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : null;

/** Mot de passe provisoire lisible : 4 syllabes + 4 chiffres + symbole (ex. Tavorine-4821!). */
function generatePassword() {
  const c = "bcdfghjklmnprstvz";
  const v = "aeiou";
  const pick = (s) => s[Math.floor(Math.random() * s.length)];
  const word = Array.from({ length: 4 }, () => pick(c) + pick(v)).join("");
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${word[0].toUpperCase()}${word.slice(1)}-${digits}!`;
}

async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Une erreur est survenue.");
  return data;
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

export default function AdministrateursPage() {
  const [admins, setAdmins] = useState(null);
  const [me, setMe] = useState(null);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState(null);
  const [editing, setEditing] = useState(null);
  const [permissionsReady, setPermissionsReady] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await readJson(await getWithAuth("/api/admin/admins"));
      setAdmins(data.admins ?? []);
      setMe(data.me);
      setPermissionsReady(data.permissionsReady !== false);
    } catch (e) {
      toast.error(e.message);
      setAdmins([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function changeRole(admin, role) {
    setBusyId(admin.id);
    try {
      await readJson(await postWithAuth("/api/admin/admins", { action: "role", id: admin.id, role }));
      setAdmins((list) => list.map((a) => (a.id === admin.id ? { ...a, role } : a)));
      toast.success(`${admin.email} est maintenant ${ROLES[role].label.toLowerCase()}`);
      // Redevenu admin : choisir tout de suite ses droits
      if (role === "admin") setEditing({ ...admin, role });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(admin) {
    setRevoking(null);
    setBusyId(admin.id);
    try {
      const data = await readJson(await postWithAuth("/api/admin/admins", { action: "revoke", id: admin.id }));
      setAdmins((list) => list.filter((a) => a.id !== admin.id));
      if (data.warning) toast.warning(data.warning);
      else toast.success(`Accès retiré à ${admin.email}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!admins) return <PageSkeleton />;

  const superCount = admins.filter((a) => a.role === "super_admin").length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Administrateurs"
        description="Comptes qui ont accès au back-office. Un super admin a tous les droits ; un admin, ceux que vous lui donnez rubrique par rubrique."
        actions={
          <Button onClick={() => setCreating(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            Nouvel admin
          </Button>
        }
      />

      {!permissionsReady && (
        <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-amber-800 text-sm dark:text-amber-200">
          Droits par rubrique pas encore actifs : appliquez la migration <code>20270113090000_admin_permissions</code>{" "}
          de l&apos;app. En attendant, un admin n&apos;a accès qu&apos;à la formation.
        </p>
      )}

      {admins.length === 0 ? (
        <EmptyState icon={Shield} title="Aucun administrateur" description="Créez le premier compte admin." />
      ) : (
        <ListGroup>
          {admins.map((a) => {
            const isMe = a.id === me;
            const lastSuper = a.role === "super_admin" && superCount <= 1;
            const locked = isMe || lastSuper;
            const role = ROLES[a.role] ?? { label: a.role, className: "bg-muted text-muted-foreground" };
            return (
              <li key={a.id} className="flex items-center gap-3.5 px-4 py-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                  {a.role === "super_admin" ? (
                    <ShieldCheck className="size-[1.125rem]" aria-hidden="true" />
                  ) : (
                    <Shield className="size-[1.125rem]" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium text-[0.9375rem] tracking-[-0.005em]">
                      {a.email ?? "Compte introuvable"}
                    </span>
                    {isMe && <span className="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-xs">Vous</span>}
                  </span>
                  {a.role === "admin" && (
                    <span className="mt-0.5 block truncate text-sm">{permissionsSummary(a.permissions)}</span>
                  )}
                  <span className="mt-0.5 block truncate text-muted-foreground text-sm">
                    {[
                      a.created_at && `Créé le ${dateFr(a.created_at)}`,
                      a.last_sign_in_at ? `dernière connexion le ${dateFr(a.last_sign_in_at)}` : "jamais connecté",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <Pill className={role.className}>{role.label}</Pill>
                {busyId === a.id ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-label="En cours" />
                ) : (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0"
                        aria-label={`Actions pour ${a.email ?? "ce compte"}`}
                        disabled={locked}
                        title={
                          isMe
                            ? "Vous ne pouvez pas modifier votre propre compte"
                            : lastSuper
                              ? "Il doit rester au moins un super admin"
                              : undefined
                        }
                      >
                        <MoreHorizontal className="size-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60 rounded-xl">
                      {a.role === "admin" && (
                        <DropdownMenuItem className="gap-2.5" onSelect={() => setEditing(a)}>
                          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
                          Modifier les droits
                        </DropdownMenuItem>
                      )}
                      {a.role === "admin" ? (
                        <DropdownMenuItem className="gap-2.5" onSelect={() => changeRole(a, "super_admin")}>
                          <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
                          Passer super admin
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem className="gap-2.5" onSelect={() => changeRole(a, "admin")}>
                          <Shield className="size-4 text-muted-foreground" aria-hidden="true" />
                          Passer admin (droits limités)
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" className="gap-2.5" onSelect={() => setRevoking(a)}>
                        <UserMinus className="size-4" aria-hidden="true" />
                        Retirer l&apos;accès
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ListGroup>
      )}

      <PermissionsDialog
        admin={editing}
        onOpenChange={(o) => !o && setEditing(null)}
        onSaved={(id, permissions) => setAdmins((list) => list.map((a) => (a.id === id ? { ...a, permissions } : a)))}
      />

      <CreateAdminDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(admin) => setAdmins((list) => [...list, admin].sort((x, y) => x.email.localeCompare(y.email)))}
      />

      <AlertDialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirer l&apos;accès de {revoking?.email} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le compte perd son rôle d&apos;administrateur et ne peut plus se connecter (une session déjà ouverte
              expire dans l&apos;heure). L&apos;adresse reste prise : pour lui redonner l&apos;accès plus tard, il
              faudra une autre adresse e-mail.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <Button variant="destructive" onClick={() => revoking && revoke(revoking)}>
              Retirer l&apos;accès
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CreateAdminDialog({ open, onOpenChange, onCreated }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("admin");
  const [permissions, setPermissions] = useState({});
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);
  const { copied, copy } = useCopy();

  // Formulaire remis à zéro à chaque ouverture
  useEffect(() => {
    if (open) {
      setEmail("");
      setRole("admin");
      setPermissions(PRESETS.find((p) => p.key === "readonly").build());
      setPassword(generatePassword());
      setShow(true);
      setDone(null);
    }
  }, [open]);

  const valid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    password.length >= MIN_PASSWORD &&
    (role === "super_admin" || Object.keys(normalizePermissions(permissions)).length > 0);

  async function submit(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    try {
      const data = await readJson(
        await postWithAuth("/api/admin/admins", { action: "create", email: email.trim(), password, role, permissions }),
      );
      onCreated(data.admin);
      setDone({ email: data.admin.email, password, role });
      toast.success("Compte admin créé");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  const message = done
    ? `Votre accès administrateur WeSafe (${ROLES[done.role].label}) :\n\nConnexion : ${LOGIN_URL}\nE-mail : ${done.email}\nMot de passe provisoire : ${done.password}`
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        {done ? (
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Compte créé</DialogTitle>
              <DialogDescription>
                Transmettez ces identifiants par un canal sûr. Le mot de passe n&apos;est affiché qu&apos;ici : il
                n&apos;est pas conservé.
              </DialogDescription>
            </DialogHeader>
            <dl className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3 text-sm">
              {[
                ["login", "Connexion", LOGIN_URL],
                ["email", "E-mail", done.email],
                ["password", "Mot de passe", done.password],
              ].map(([key, label, value]) => (
                <div key={key} className="flex items-center gap-2">
                  <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 flex-1 truncate font-mono text-xs">{value}</dd>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    aria-label={`Copier ${label.toLowerCase()}`}
                    onClick={() => copy(key, value)}
                  >
                    {copied === key ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  </Button>
                </div>
              ))}
            </dl>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => copy("message", message)}>
                {copied === "message" ? <Check className="size-4" /> : <Copy className="size-4" />}
                Copier le message
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                Terminé
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Nouvel administrateur</DialogTitle>
              <DialogDescription>
                Utilisez une adresse qui n&apos;a pas déjà de compte WeSafe (candidat, entreprise ou centre).
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-2">
              <Label htmlFor="admin-email">E-mail</Label>
              <Input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="prenom@wesafeapp.fr"
                autoComplete="off"
                required
                autoFocus
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Rôle</Label>
              <Segmented value={role} onChange={setRole} options={ROLE_OPTIONS} label="Rôle" />
              <p className="text-muted-foreground text-xs">{ROLES[role].hint}</p>
            </div>

            {role === "admin" && (
              <div className="flex flex-col gap-2">
                <Label>Droits</Label>
                <PermissionsEditor value={permissions} onChange={setPermissions} />
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="admin-password">Mot de passe provisoire</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    id="admin-password"
                    type={show ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    className="pr-9 font-mono"
                    maxLength={72}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
                  <Wand2 className="size-4" aria-hidden="true" />
                  Générer
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">
                {MIN_PASSWORD} caractères minimum. Affiché une seule fois, après la création.
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                Annuler
              </Button>
              <Button type="submit" disabled={!valid || saving}>
                {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                Créer le compte
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PermissionsDialog({ admin, onOpenChange, onSaved }) {
  const [permissions, setPermissions] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (admin) setPermissions(normalizePermissions(admin.permissions));
  }, [admin]);

  const empty = Object.keys(normalizePermissions(permissions)).length === 0;

  async function save() {
    setSaving(true);
    try {
      const data = await readJson(
        await postWithAuth("/api/admin/admins", { action: "permissions", id: admin.id, permissions }),
      );
      onSaved(admin.id, data.permissions);
      toast.success(`Droits de ${admin.email} enregistrés`, {
        description: "Pris en compte à son prochain chargement de page.",
      });
      onOpenChange(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!admin} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Droits de {admin?.email}</DialogTitle>
          <DialogDescription>
            « Voir » ouvre la rubrique ; « Valider » change les statuts (valider, refuser, suspendre) ; « Modifier » et
            « Supprimer » touchent aux données. Les droits sont vérifiés en base.
          </DialogDescription>
        </DialogHeader>
        <PermissionsEditor value={permissions} onChange={setPermissions} disabled={saving} />
        {empty && (
          <p className="text-amber-700 text-xs dark:text-amber-300">
            Sans aucun droit, ce compte ne voit que son accueil et son pense-bête.
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Annuler
          </Button>
          <Button type="button" onClick={save} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
