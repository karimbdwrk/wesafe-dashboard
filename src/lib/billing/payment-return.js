"use client";

// Retour d'un paiement : Stripe renvoie sur la page avant que le webhook ait mis la base à jour.
// La page relit donc ses données jusqu'à voir le changement, puis l'annonce.
import { toast } from "sonner";

import { clearPendingCheckout, readPendingCheckout } from "@/lib/billing/start-checkout";
import { supabase } from "@/lib/supabase/supabaseClient";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Relit `read()` toutes les 2 s jusqu'à `isDone(valeur)` ou 30 s ; s'arrête si `alive()` devient faux. */
export async function pollUntil(read, isDone, { interval = 2000, timeout = 30000, alive = () => true } = {}) {
  const end = Date.now() + timeout;
  let value;
  while (alive()) {
    value = await read();
    if (isDone(value)) return { done: true, value };
    if (Date.now() >= end) break;
    await sleep(interval);
  }
  return { done: false, value };
}

/** Début du paiement qui revient (posé par useStartCheckout, marge de 2 min pour l'horloge), puis oubli. */
export function takePaymentStart() {
  const started = readPendingCheckout()?.startedAt;
  clearPendingCheckout();
  return (started ?? Date.now() - 15 * 60 * 1000) - 2 * 60 * 1000;
}

/** Le webhook a-t-il traité ce paiement ? Il journalise `transactions` en dernier. */
export async function paymentRecorded(companyId, eventType, since) {
  if (!companyId) return false;
  const { data } = await supabase
    .from("transactions")
    .select("id")
    .eq("company_id", companyId)
    .eq("event_type", eventType)
    .gte("created_at", new Date(since).toISOString())
    .limit(1);
  return (data?.length ?? 0) > 0;
}

/**
 * Attente affichée : « Paiement reçu… » puis confirmation, ou message de patience
 * si le webhook tarde (la mise à jour arrivera sans recharger la page suivante).
 */
export async function awaitPayment({ pending, success, slow, read, isDone, alive }) {
  const id = toast.loading(pending);
  const { done } = await pollUntil(read, isDone, { alive });
  if (!alive()) return toast.dismiss(id);
  if (done) toast.success(success, { id });
  else toast.info(slow, { id, duration: 8000 });
}
