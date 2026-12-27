"use client";

// Lancement d'un paiement : la route /api/stripe/* crée la session Stripe (`elements: true`
// → `ui_mode: elements`) et la page de paiement du site /dashboard/paiement l'affiche.
// Sans clé publique Stripe, la route renvoie le lien de la page Stripe (repli).
import { useCallback } from "react";

import { useRouter } from "next/navigation";

import { toast } from "sonner";

import { postWithAuth } from "@/lib/supabase/auth-fetch";

export const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
export const PAYMENT_PATH = "/dashboard/paiement";
const STORAGE_KEY = "wesafe_checkout";

/** Paiement en cours (onglet courant) : { clientSecret, cancelPath, defaults, title, startedAt }. */
export function readPendingCheckout() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function clearPendingCheckout() {
  sessionStorage.removeItem(STORAGE_KEY);
}

/**
 * `const startCheckout = useStartCheckout()` puis `await startCheckout(route, body, { title })`.
 * Renvoie true si l'on part vers le paiement, false (message affiché) sinon.
 */
export function useStartCheckout() {
  const router = useRouter();
  return useCallback(
    async (route, body, { title } = {}) => {
      try {
        const res = await postWithAuth(route, { ...body, elements: Boolean(PUBLISHABLE_KEY) });
        const data = await res.json().catch(() => ({}));
        if (data.clientSecret) {
          sessionStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              clientSecret: data.clientSecret,
              cancelPath: data.cancelPath,
              defaults: data.defaults ?? null,
              title: title ?? null,
              startedAt: Date.now(),
            }),
          );
          router.push(PAYMENT_PATH);
          return true;
        }
        if (data.url) {
          window.location.href = data.url;
          return true;
        }
        toast.error(data.error ?? "Une erreur est survenue, réessayez.");
      } catch {
        toast.error("Connexion impossible, réessayez.");
      }
      return false;
    },
    [router],
  );
}
