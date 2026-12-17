"use client";

import { useEffect, useState } from "react";

import { FlaskConical } from "lucide-react";

import { isDemoId } from "@/lib/demo";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Bandeau des comptes de démonstration : rappelle au prospect que les données
 * sont fictives, remises à zéro chaque nuit, et que les paiements sont désactivés.
 */
export function DemoBanner() {
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setDemo(isDemoId(data.session?.user?.id)));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setDemo(isDemoId(session?.user?.id)));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!demo) return null;

  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
      <FlaskConical className="size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <p className="flex-1 text-sm">
        <span className="font-medium">Compte de démonstration.</span> Les données sont fictives et remises à zéro chaque
        nuit. Les paiements sont désactivés.
      </p>
    </div>
  );
}
