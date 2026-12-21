import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { ARTICLE_PROSE, articleDate } from "@/lib/blog";
import { structureArticle } from "@/lib/blog-content";
import { getArticle, getPublishedArticles, getRelatedArticles } from "@/lib/blog-server";
import { faqPage } from "@/lib/seo/jsonld";

import { ArticleCard, ArticleCover } from "../_components/article-card";
import { ReadingProgress, ShareButton } from "./_components/article-client";

// Rendu serveur : articles générés au build, puis régénérés au plus toutes les heures
export const revalidate = 3600;

export async function generateStaticParams() {
  const articles = await getPublishedArticles();
  return articles.map((a) => ({ slug: a.slug }));
}

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();
  const related = await getRelatedArticles(article);
  // En bref, sommaire, FAQ et sources lus dans le contenu (conventions : src/lib/blog-content.js)
  const { summary, toc, bodyHtml, faq, sourcesHtml } = structureArticle(article.content);

  return (
    <>
      <ReadingProgress />
      {faq.length > 0 && <JsonLd data={faqPage(faq)} />}
      <div className="mt-16 min-h-screen bg-background">
        <div className="mx-auto max-w-[44rem] px-6 pt-6 md:pt-10">
          <Breadcrumbs
            items={[
              { name: "Accueil", path: "/" },
              { name: "Blog", path: "/blog" },
              { name: article.title.trim(), path: `/blog/${article.slug}` },
            ]}
          />
        </div>

        <article>
          <header className="mx-auto max-w-[44rem] px-6 pt-8 md:pt-10">
            {article.category && (
              <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">{article.category}</p>
            )}
            <h1 className="mt-3 text-balance font-(family-name:--font-heading) font-bold text-[2.25rem] text-foreground leading-[1.08] tracking-[-0.03em] md:text-[3rem]">
              {article.title}
            </h1>
            {article.excerpt && (
              <p className="mt-5 text-[1.1875rem] text-muted-foreground leading-relaxed tracking-[-0.005em] md:text-[1.3125rem]">
                {article.excerpt}
              </p>
            )}
            <div className="mt-7 flex items-center justify-between gap-4 border-border/60 border-t pt-5">
              <p className="text-[0.875rem] text-muted-foreground">
                {[
                  article.author && (
                    <span key="a" className="font-medium text-foreground">
                      {article.author}
                    </span>
                  ),
                  articleDate(article.published_at),
                  article.reading_time && `${article.reading_time} min de lecture`,
                ]
                  .filter(Boolean)
                  .flatMap((part, i) => (i ? [" · ", part] : [part]))}
              </p>
              <ShareButton title={article.title} />
            </div>
          </header>

          {article.cover_image && (
            <div className="mx-auto mt-10 max-w-5xl px-6">
              <ArticleCover
                article={article}
                sizes="(min-width: 1024px) 1024px, 100vw"
                priority
                className="aspect-[16/9] rounded-[28px]"
              />
            </div>
          )}

          <div className="mx-auto max-w-[44rem] px-6 pt-10 pb-20 md:pt-14">
            {summary && <SummaryBox html={summary.html} />}
            {toc.length >= 3 && <TableOfContents items={toc} />}
            {bodyHtml ? (
              <div
                className={ARTICLE_PROSE}
                // biome-ignore lint/security/noDangerouslySetInnerHtml: contenu nettoyé à l'enregistrement dans le back-office
                dangerouslySetInnerHTML={{ __html: bodyHtml }}
              />
            ) : null}
            {sourcesHtml && <Sources html={sourcesHtml} />}
          </div>
        </article>

        {related.length > 0 && (
          <section
            aria-labelledby="related-heading"
            className="border-border/60 border-t bg-secondary/30 px-6 py-16 md:py-20"
          >
            <div className="mx-auto max-w-6xl">
              <h2 id="related-heading" className="font-semibold text-[1.375rem] text-foreground tracking-[-0.02em]">
                À lire aussi
              </h2>
              <ul className="mt-6 grid gap-x-6 gap-y-6 sm:grid-cols-2 sm:gap-y-10 lg:grid-cols-3">
                {related.map((a) => (
                  <li key={a.id}>
                    <ArticleCard article={a} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

/* ─── Blocs de structure (conventions de rédaction : src/lib/blog-content.js) ─── */

/** « En bref » : la réponse courte, en tête de l'article. */
function SummaryBox({ html }) {
  return (
    <aside
      aria-label="En bref"
      className="mb-10 rounded-[20px] bg-primary/[0.06] px-5 py-4 ring-1 ring-primary/15 ring-inset md:px-6 md:py-5"
    >
      <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">En bref</p>
      <div
        className={`${ARTICLE_PROSE} mt-1.5 text-[1rem] [&>*:last-child]:mb-0 [&_p]:my-2 [&_p]:text-foreground [&_ul]:my-2`}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: contenu nettoyé à l'enregistrement dans le back-office
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </aside>
  );
}

/** Sommaire des sections (H2), à partir de trois sections. */
function TableOfContents({ items }) {
  return (
    <nav
      aria-labelledby="toc-heading"
      className="mb-12 rounded-[20px] border border-border/70 bg-card px-5 py-4 md:px-6"
    >
      <p id="toc-heading" className="font-semibold text-[0.8125rem] text-muted-foreground tracking-[0.01em]">
        Sommaire
      </p>
      <ol className="mt-2 space-y-0.5">
        {items.map((item, index) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="-mx-2 flex gap-3 rounded-lg px-2 py-1.5 text-[0.9375rem] text-foreground/85 leading-snug transition-colors hover:bg-muted hover:text-foreground"
            >
              <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">{index + 1}</span>
              {item.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Sources citées, en fin d'article. */
function Sources({ html }) {
  return (
    <section aria-labelledby="sources" className="mt-14 border-border/60 border-t pt-8">
      <h2 id="sources" className="scroll-mt-24 font-semibold text-[1.0625rem] text-foreground tracking-[-0.01em]">
        Sources
      </h2>
      <div
        className={`${ARTICLE_PROSE} mt-3 text-[0.875rem] [&>*:last-child]:mb-0 [&_li]:leading-relaxed [&_p]:my-2 [&_p]:text-muted-foreground [&_ul]:my-2 [&_ul]:text-muted-foreground`}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: contenu nettoyé à l'enregistrement dans le back-office
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </section>
  );
}
