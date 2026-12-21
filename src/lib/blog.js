/**
 * Blog : rendu partagé entre la page publique /blog/[slug] et l'éditeur du
 * back-office (dashboard/blog), pour que l'aperçu soit identique à la publication.
 */

import { postWithAuth } from "@/lib/supabase/auth-fetch";

// Typographie de lecture : corps 17 px, interlignage généreux, titres resserrés.
/** Typographie du contenu des articles (page publique et éditeur), tableaux compris. */
export const ARTICLE_PROSE =
  "text-[1.0625rem] text-foreground leading-[1.7] [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/40 [&_a]:underline-offset-[3px] hover:[&_a]:decoration-primary [&_blockquote]:my-8 [&_blockquote]:border-primary/50 [&_blockquote]:border-l-2 [&_blockquote]:pl-5 [&_blockquote]:font-medium [&_blockquote]:text-[1.1875rem] [&_blockquote]:text-foreground [&_blockquote]:leading-relaxed [&_blockquote]:tracking-[-0.01em] [&_em]:italic [&_i]:italic [&_h2]:mt-12 [&_h2]:mb-4 [&_h2]:font-bold [&_h2]:text-[1.625rem] [&_h2]:text-foreground [&_h2]:leading-[1.2] [&_h2]:tracking-[-0.02em] [&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:font-semibold [&_h3]:text-[1.25rem] [&_h3]:tracking-[-0.015em] [&_li]:pl-1 [&_li]:leading-[1.7] [&_li]:marker:text-muted-foreground [&_ol]:my-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ol]:text-foreground/85 [&_p]:my-5 [&_p]:text-foreground/85 [&_strong]:font-semibold [&_strong]:text-foreground [&_b]:font-semibold [&_b]:text-foreground [&_ul]:my-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ul]:text-foreground/85 [&_h2]:scroll-mt-24 [&_[data-table]]:my-7 [&_[data-table]]:overflow-x-auto [&_table]:my-7 [&_table]:w-full [&_table]:border-separate [&_table]:border-spacing-0 [&_table]:overflow-hidden [&_table]:rounded-[16px] [&_table]:border [&_table]:border-border/70 [&_table]:text-[0.9375rem] [&_table]:leading-snug [&_th]:bg-muted/60 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:align-bottom [&_th]:font-semibold [&_th]:text-foreground [&_td]:border-border/60 [&_td]:border-t [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_td]:text-foreground/85 [&_[data-table]>table]:my-0 [&>*:first-child]:mt-0";

export const articleDate = (iso, month = "long") =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month, year: "numeric" }) : "";

/**
 * Back-office : met à jour tout de suite le blog public (/blog, articles,
 * sitemap) après une modification. Sans effet bloquant : en cas d'échec, les
 * pages se régénèrent seules dans l'heure.
 */
export function refreshPublicBlog(...slugs) {
  postWithAuth("/api/admin/blog/revalidate", { slugs: slugs.filter(Boolean) })
    .then((res) => {
      if (!res.ok) console.warn("[blog] mise à jour du site public :", res.status);
    })
    .catch((err) => console.warn("[blog] mise à jour du site public :", err));
}
