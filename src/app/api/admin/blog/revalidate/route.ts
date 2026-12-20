import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";

/**
 * Mise en ligne immédiate du blog public après une modification dans le
 * back-office (publication, brouillon, enregistrement, suppression).
 *   POST { slugs: string[] } → régénère /blog, /blog/<slug> et le sitemap.
 * Les pages relisent la base (articles publiés seulement) : la route ne
 * publie rien elle-même, le droit « Voir » sur le Blog suffit.
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function POST(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "blog", "read");
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const slugs: string[] = Array.isArray(body?.slugs)
    ? body.slugs.filter((s: unknown): s is string => typeof s === "string" && SLUG.test(s)).slice(0, 10)
    : [];

  revalidatePath("/blog");
  for (const slug of new Set(slugs)) revalidatePath(`/blog/${slug}`);
  revalidatePath("/sitemap.xml");

  return NextResponse.json({ ok: true, revalidated: ["/blog", ...slugs.map((s) => `/blog/${s}`)] });
}
