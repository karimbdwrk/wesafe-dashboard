import { NextResponse } from "next/server";

import { getRequestUser } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Lien temporaire vers un fichier privé envoyé par l'utilisateur connecté.
 * Les règles de stockage de `identity-documents` n'autorisent que l'ajout :
 * le candidat ne peut pas signer lui-même l'adresse de sa propre pièce. On
 * signe ici en service role, uniquement pour un fichier rangé dans SON dossier
 * (`<id>/…`, chemin des envois de l'app et du site).
 */
const BUCKETS = new Set(["identity-documents", "pro-documents"]);

export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const { bucket, path } = await req.json().catch(() => ({}));
  if (typeof bucket !== "string" || typeof path !== "string" || !BUCKETS.has(bucket)) {
    return NextResponse.json({ error: "Fichier invalide" }, { status: 400 });
  }
  const parts = path.split("/");
  if (parts.length < 2 || parts[0] !== user.id || parts.some((p) => p === ".." || p === "")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUrl(path, 600);
  if (error || !data?.signedUrl) return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
  return NextResponse.json({ url: data.signedUrl });
}
