import { NextResponse } from "next/server";

import { getRequestUser } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Passage de l'app mobile au site sans se reconnecter.
 *
 * L'app ouvre le site avec son access token ; la page /auth/app l'envoie ici.
 * On ne réutilise PAS la session de l'app (partager son refresh token ferait
 * déconnecter l'app dès que le site le renouvelle) : on émet un lien magique
 * à usage unique (aucun email envoyé) que le navigateur échange contre sa
 * propre session via verifyOtp.
 */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user?.email) {
    return NextResponse.json({ error: "Session de l'app invalide ou expirée." }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email: user.email,
  });

  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error("[app-handoff] generateLink :", error?.message);
    return NextResponse.json({ error: "Connexion impossible pour le moment." }, { status: 500 });
  }

  return NextResponse.json({ token_hash: tokenHash }, { headers: { "Cache-Control": "no-store" } });
}
