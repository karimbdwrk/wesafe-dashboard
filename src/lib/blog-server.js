import { cache } from "react";

import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Blog : lecture des articles publiés côté serveur (client anonyme, RLS :
 * seuls les articles publiés sont lisibles). Partagé entre les pages, leurs
 * métadonnées et le JSON-LD ; `cache` évite de relire le même article deux
 * fois dans un même rendu.
 * Table articles : id, slug, title, excerpt, cover_image, content (HTML),
 * author, published_at, category, reading_time, published.
 */

const CARD_COLUMNS = "id, slug, title, excerpt, cover_image, author, published_at, category, reading_time";

export const getPublishedArticles = cache(async () => {
  const { data, error } = await supabase
    .from("articles")
    .select(CARD_COLUMNS)
    .eq("published", true)
    .order("published_at", { ascending: false });
  if (error) console.error("[blog] liste des articles :", error.message);
  return data ?? [];
});

export const getArticle = cache(async (slug) => {
  if (!slug) return null;
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) console.error("[blog] article :", error.message);
  return data ?? null;
});

/** « À lire aussi » : même catégorie d'abord, sinon les plus récents. */
export async function getRelatedArticles(article, limit = 3) {
  const all = await getPublishedArticles();
  const others = all.filter((a) => a.slug !== article.slug);
  const sameCategory = article.category ? others.filter((a) => a.category === article.category) : [];
  return (sameCategory.length ? sameCategory : others).slice(0, limit);
}
