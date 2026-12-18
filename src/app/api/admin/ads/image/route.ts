import { NextResponse } from "next/server";

import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Envoi du visuel d'une publicité (super admin) dans le bucket public home-ads.
 * POST multipart { file } → { url, path }. Le rattachement à la publicité se fait
 * à l'enregistrement (POST /api/admin/ads, action save) ; l'ancien visuel est
 * alors supprimé.
 */

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "ads", "update");
  if (denied) return denied;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Format accepté : JPEG, PNG ou WebP." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image trop lourde (5 Mo au plus)." }, { status: 400 });

  const path = `ads/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from("home-ads")
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, cacheControl: "31536000" });
  if (error) return NextResponse.json({ error: "Envoi du visuel impossible." }, { status: 500 });

  const { data } = supabaseAdmin.storage.from("home-ads").getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl, path });
}
