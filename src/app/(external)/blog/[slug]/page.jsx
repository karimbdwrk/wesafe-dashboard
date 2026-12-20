import Link from "next/link";
import { notFound } from "next/navigation";

import { ChevronLeft } from "lucide-react";

import { ARTICLE_PROSE, articleDate } from "@/lib/blog";
import { getArticle, getPublishedArticles, getRelatedArticles } from "@/lib/blog-server";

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

  return (
    <>
      <ReadingProgress />
      <div className="mt-16 min-h-screen bg-background">
        <div className="mx-auto max-w-[44rem] px-6 pt-6 md:pt-10">
          <Link
            href="/blog"
            className="-ml-1.5 inline-flex h-9 items-center gap-0.5 rounded-full pr-3 pl-1.5 font-medium text-[0.9375rem] text-primary transition-colors hover:bg-primary/10 active:opacity-60"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
            Blog
          </Link>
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
            {article.content ? (
              <div
                className={ARTICLE_PROSE}
                // biome-ignore lint/security/noDangerouslySetInnerHtml: contenu nettoyé à l'enregistrement dans le back-office
                dangerouslySetInnerHTML={{ __html: article.content }}
              />
            ) : null}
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
