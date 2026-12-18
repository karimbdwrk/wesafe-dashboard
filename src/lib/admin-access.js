"use client";

import { useEffect, useState } from "react";

import { normalizePermissions, PRESETS } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Accès de l'admin connecté ({ role, permissions }), lu une fois par session
 * puis partagé entre le menu, les gardes et les pages.
 *   undefined : chargement ; null : pas un compte admin.
 * Simple affichage : les droits sont vérifiés en base et par les routes API.
 */

const TRAINING_DEFAULT = PRESETS.find((p) => p.key === "training").build();

let cached = { userId: null, promise: null };

async function fetchAccess(userId) {
  let { data, error } = await supabase.from("admins").select("role, permissions").eq("id", userId).maybeSingle();
  if (error) {
    // Colonne permissions absente (migration pas encore appliquée) : ancien fonctionnement
    ({ data } = await supabase.from("admins").select("role").eq("id", userId).maybeSingle());
    if (data?.role === "admin") data = { ...data, permissions: TRAINING_DEFAULT };
  }
  if (!data) return null;
  return {
    role: data.role === "super_admin" ? "super_admin" : "admin",
    permissions: data.role === "super_admin" ? {} : normalizePermissions(data.permissions),
  };
}

export async function loadAdminAccess() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = session?.user?.id ?? null;
  if (!userId) return null;
  if (cached.userId !== userId || !cached.promise) {
    cached = { userId, promise: fetchAccess(userId).catch(() => null) };
  }
  return cached.promise;
}

/** Oublie l'accès mis en cache (déconnexion, droits modifiés). */
export function resetAdminAccess() {
  cached = { userId: null, promise: null };
}

/** @returns {{ role: "admin" | "super_admin", permissions: Record<string, string[]> } | null | undefined} */
export function useAdminAccess() {
  /** @type {[{ role: "admin" | "super_admin", permissions: Record<string, string[]> } | null | undefined, Function]} */
  const [access, setAccess] = useState(undefined);
  useEffect(() => {
    let alive = true;
    loadAdminAccess().then((a) => alive && setAccess(a));
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        resetAdminAccess();
        loadAdminAccess().then((a) => alive && setAccess(a));
      }
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return access;
}
