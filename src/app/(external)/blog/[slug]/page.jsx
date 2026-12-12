"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useParams } from "next/navigation";

import { Check, ChevronLeft, Link2, Newspaper, Share } from "lucide-react";
import { MotionConfig, motion, useScroll, useSpring } from "motion/react";

import { ARTICLE_PROSE, articleDate } from "@/lib/blog";
import { supabase } from "@/lib/supabase/supabaseClient";

import { ArticleCard, ArticleCover } from "../_components/article-card";

// Table Supabase : articles (id, slug, title, excerpt, cover_image, content (HTML), author, published_at, category, reading_time, published)

export default function ArticlePage() {
  const { slug } = useParams();
  const [article, setArticle] = useState(undefined);
  const [related, setRelated] = useState([]);

  useEffect(() => {
    if (!slug) return;
    supabase
      .from("articles")
      .select("*")
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle()
      .then(({ data }) => {
        setArticle(data ?? null);
        if (!data) return;
        // À lire aussi : même catégorie d'abord, sinon les plus récents
        let q = supabase
          .from("articles")
          .select("id, slug, title, cover_image, published_at, reading_time, category")
          .eq("published", true)
          .neq("slug", slug)
          .order("published_at", { ascending: false })
          .limit(3);
        if (data.category) q = q.eq("category", data.category);
        q.then(({ data: rel }) => setRelated(rel ?? []));
      });
  }, [slug]);

  if (article === null) {
    return (
      <div className="mt-16 flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-muted">
          <Newspaper className="size-5 text-muted-foreground" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-semibold text-[1.25rem] text-foreground">Article introuvable</h1>
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          Il a peut-être été retiré ou son adresse a changé.
        </p>
        <Link
          href="/blog"
          className="mt-6 inline-flex h-10 items-center rounded-full bg-muted px-5 font-semibold text-[0.875rem] text-foreground active:opacity-70"
        >
          Tous les articles
        </Link>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {article && <ReadingProgress />}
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

        {article === undefined ? (
          <ArticleSkeleton />
        ) : (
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
        )}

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
    </MotionConfig>
  );
}

/** Fine barre de progression de lecture, sous l'en-tête du site (suivie au scroll, lissée par spring). */
function ReadingProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 300, damping: 40, restDelta: 0.001 });
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed inset-x-0 top-16 z-40 h-0.5 origin-left bg-primary"
    />
  );
}

/** Partage natif (mobile) ou copie du lien, avec confirmation sur place. */
function ShareButton({ title }) {
  const [copied, setCopied] = useState(false);
  // Lu après le montage : le rendu serveur ne connaît pas navigator.share
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(Boolean(navigator.share)), []);
  const share = async () => {
    const url = window.location.href;
    if (canShare) {
      try {
        await navigator.share({ title, url });
      } catch {
        /* partage annulé */
      }
      return;
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const Icon = copied ? Check : canShare ? Share : Link2;
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3.5 font-semibold text-[0.8125rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70"
    >
      <Icon className="size-4" aria-hidden="true" />
      <span aria-live="polite">{copied ? "Lien copié" : "Partager"}</span>
    </button>
  );
}

function ArticleSkeleton() {
  return (
    <div className="mx-auto max-w-[44rem] animate-pulse px-6 pt-10" aria-hidden="true">
      <div className="h-3 w-20 rounded-full bg-muted" />
      <div className="mt-4 h-10 w-11/12 rounded-full bg-muted" />
      <div className="mt-3 h-10 w-2/3 rounded-full bg-muted" />
      <div className="mt-6 h-4 w-full rounded-full bg-muted" />
      <div className="mt-2 h-4 w-4/5 rounded-full bg-muted" />
      <div className="mt-10 aspect-[16/9] rounded-[28px] bg-muted" />
    </div>
  );
}
