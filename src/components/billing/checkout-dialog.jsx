"use client";

// Paiement intégré au site : formulaire Stripe (Embedded Checkout) dans une fenêtre,
// sans quitter wesafeapp.fr. Les routes /api/stripe/* créent la session
// (`embedded: true` → `ui_mode: embedded_page`) ; une fois payé, Stripe renvoie
// sur la page de succès habituelle ; fermer la fenêtre = paiement annulé.
import { useCallback, useState } from "react";

import { useRouter } from "next/navigation";

import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { postWithAuth } from "@/lib/supabase/auth-fetch";

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

let stripePromise;
const getStripe = () => {
  if (!stripePromise) stripePromise = loadStripe(PUBLISHABLE_KEY);
  return stripePromise;
};

/**
 * `const checkout = useCheckout()` puis `await checkout.start(route, body, { title, onCancel })`
 * et `{checkout.dialog}` dans le rendu. Renvoie true si le paiement s'est ouvert.
 * Sans clé publique Stripe, la route renvoie le lien de la page Stripe (repli).
 */
export function useCheckout() {
  const router = useRouter();
  const [session, setSession] = useState(null);

  const start = useCallback(async (route, body, { title, onCancel } = {}) => {
    try {
      const res = await postWithAuth(route, { ...body, embedded: Boolean(PUBLISHABLE_KEY) });
      const data = await res.json().catch(() => ({}));
      if (data.clientSecret) {
        setSession({ clientSecret: data.clientSecret, cancelPath: data.cancelPath, title, onCancel });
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
  }, []);

  const cancel = useCallback(() => {
    if (!session) return;
    setSession(null);
    session.onCancel?.();
    if (session.cancelPath) router.replace(session.cancelPath);
  }, [session, router]);

  const dialog = <CheckoutDialog session={session} onCancel={cancel} />;
  return { start, dialog, open: Boolean(session) };
}

function CheckoutDialog({ session, onCancel }) {
  return (
    <Dialog open={Boolean(session)} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent
        className="flex max-h-[94dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1080px]"
        // Un clic à côté ne doit pas fermer le paiement en cours (Échap et la croix restent possibles)
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="border-b px-6 py-4 text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Lock className="size-4 text-muted-foreground" aria-hidden />
            {session?.title ?? "Paiement sécurisé"}
          </DialogTitle>
          <DialogDescription className="flex items-center gap-1.5 text-xs">
            <ShieldCheck className="size-3.5" aria-hidden />
            Paiement chiffré traité par Stripe : vos coordonnées bancaires ne transitent pas par WeSafe.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-[520px] overflow-y-auto bg-white">
          {session && (
            <EmbeddedCheckoutProvider
              key={session.clientSecret}
              stripe={getStripe()}
              options={{ clientSecret: session.clientSecret }}
            >
              <EmbeddedCheckout className="py-2" />
            </EmbeddedCheckoutProvider>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
