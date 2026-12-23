"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { isDemoEmail } from "@/lib/demo";
import { currentNext } from "@/lib/safe-next";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";

const FormSchema = z.object({
  email: z.string().email({ message: "Veuillez entrer une adresse email valide." }),
  password: z.string().min(6, { message: "Le mot de passe doit contenir au moins 6 caractères." }),
  remember: z.boolean().optional(),
});

/** Champs un peu plus hauts que ceux du dashboard : formulaire seul à l'écran, saisie au doigt. */
const FIELD = "h-11 rounded-xl px-3.5 text-[0.9375rem]";

export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.infer<typeof FormSchema>>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      email: "",
      password: "",
      remember: false,
    },
  });
  const router = useRouter();

  const onSubmit = async (data: z.infer<typeof FormSchema>) => {
    const { email, password } = data;
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email, password });
    // Compte bloqué par l'administration (bannissement Supabase Auth, voir /api/admin/accounts)
    if (authError?.code === "user_banned" && isDemoEmail(email)) {
      toast.error("Démo indisponible", {
        description: "La démonstration est momentanément désactivée. Contactez-nous à support@wesafeapp.fr.",
      });
      return;
    }
    if (authError?.code === "user_banned") {
      toast.error("Compte bloqué", {
        description: "Ce compte a été bloqué par WeSafe. Écrivez à support@wesafeapp.fr pour en savoir plus.",
      });
      return;
    }
    if (authError || !authData.user) {
      toast.error("Échec de la connexion", { description: authError?.message || "Identifiants invalides." });
      return;
    }

    const userId = authData.user.id;

    const maxAge = data.remember ? `; max-age=${30 * 24 * 60 * 60}` : "";
    const cookieOptions = `path=/; SameSite=Lax${maxAge}`;

    // 1. Candidat → table profiles
    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, profile_status")
      .eq("id", userId)
      .maybeSingle();
    if (profileData) {
      if (profileData.profile_status === "deleted") {
        await supabase.auth.signOut();
        toast.error("Compte supprimé", {
          description:
            "Ce compte a été supprimé et n'est plus accessible. Besoin d'aide ? Contactez support@wesafeapp.fr.",
        });
        return;
      }
      document.cookie = `user_role=candidate; ${cookieOptions}`;
      logActivity(userId, "login", { role: "candidate" });
      toast.success("Connexion réussie", { description: "Bienvenue !" });
      router.push(currentNext() ?? "/dashboard/default");
      return;
    }

    // 2. Super admin → table admins (role super_admin)
    const { data: adminData } = await supabase.from("admins").select("role").eq("id", userId).maybeSingle();
    if (adminData?.role === "super_admin") {
      document.cookie = `user_role=super_admin; ${cookieOptions}`;
      logActivity(userId, "login", { role: "super_admin" });
      toast.success("Connexion réussie", { description: "Bienvenue, super admin !" });
      router.push(currentNext() ?? "/dashboard/default");
      return;
    }

    // 3. Entreprise → table companies
    const { data: companyData } = await supabase
      .from("companies")
      .select("id, company_status")
      .eq("id", userId)
      .maybeSingle();
    if (companyData) {
      if (companyData.company_status === "deleted") {
        await supabase.auth.signOut();
        toast.error("Compte supprimé", {
          description:
            "Ce compte a été supprimé et n'est plus accessible. Besoin d'aide ? Contactez support@wesafeapp.fr.",
        });
        return;
      }
      document.cookie = `user_role=company; ${cookieOptions}`;
      logActivity(userId, "login", { role: "company" });
      toast.success("Connexion réussie", { description: "Bienvenue !" });
      router.push(currentNext() ?? "/dashboard/default");
      return;
    }

    // 4. Centre de formation → table training_centers
    const { data: centerData } = await supabase
      .from("training_centers")
      .select("id, status")
      .eq("id", userId)
      .maybeSingle();
    if (centerData) {
      if (centerData.status === "deleted") {
        await supabase.auth.signOut();
        toast.error("Compte supprimé", {
          description:
            "Ce compte a été supprimé et n'est plus accessible. Besoin d'aide ? Contactez support@wesafeapp.fr.",
        });
        return;
      }
      document.cookie = `user_role=center; ${cookieOptions}`;
      logActivity(userId, "login", { role: "center" });
      toast.success("Connexion réussie", { description: "Bienvenue !" });
      router.push(currentNext() ?? "/dashboard/centre");
      return;
    }

    // 5. Admin simple
    if (adminData?.role === "admin") {
      document.cookie = `user_role=admin; ${cookieOptions}`;
      logActivity(userId, "login", { role: "admin" });
      toast.success("Connexion réussie", { description: "Bienvenue, admin !" });
      router.push(currentNext() ?? "/dashboard/default");
      return;
    }

    // Aucun rôle reconnu
    await supabase.auth.signOut({ scope: "local" });
    toast.error("Accès refusé", { description: "Aucun compte associé à cet identifiant." });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Adresse e-mail</FormLabel>
              <FormControl>
                <Input
                  id="email"
                  type="email"
                  placeholder="vous@exemple.fr"
                  autoComplete="email"
                  className={FIELD}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mot de passe</FormLabel>
              <FormControl>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className={`${FIELD} pr-11`}
                    {...field}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    className="-translate-y-1/2 absolute top-1/2 right-1.5 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground active:bg-muted"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="remember"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center">
              <FormControl>
                <Checkbox
                  id="login-remember"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  className="size-4"
                />
              </FormControl>
              <FormLabel htmlFor="login-remember" className="ml-1 font-medium text-muted-foreground text-sm">
                Se souvenir de moi pendant 30 jours
              </FormLabel>
            </FormItem>
          )}
        />
        <Button
          className="h-11 w-full rounded-xl text-[0.9375rem] transition-transform active:scale-[0.98]"
          type="submit"
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {form.formState.isSubmitting ? "Connexion…" : "Se connecter"}
        </Button>
      </form>
    </Form>
  );
}
