"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { Newspaper } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

import { spring } from "@/components/landing/motion/springs";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { ArticleCard, ArticleCardSkeleton, ArticleCover, ArticleMeta } from "./_components/article-card";

// Table Supabase : articles (id, slug, title, excerpt, cover_image, author, published_at, category, reading_time, published)

export default function BlogPage() {
  const [articles, setArticles] = useState(null);
  const [category, setCategory] = useState("");

  useEffect(() => {
    supabase
      .from("articles")
      .select("id, slug, title, excerpt, cover_image, author, published_at, category, reading_time")
      .eq("published", true)
      .order("published_at", { ascending: false })
      .then(({ data }) => setArticles(data ?? []));
  }, []);

  const categories = [...new Set((articles ?? []).map((a) => a.category).filter(Boolean))];
  const filtered = (articles ?? []).filter((a) => !category || a.category === category);
  // À la une : le dernier article, seulement sans filtre
  const featured = !category ? filtered[0] : null;
  const rest = featured ? filtered.slice(1) : filtered;

  return (
    <MotionConfig reducedMotion="user">
      <div className="mt-16 min-h-screen bg-background">
        <header className="mx-auto max-w-6xl px-6 pt-12 pb-8 md:pt-16">
          <p className="text-eyebrow text-primary">Blog</p>
          <h1 className="mt-3 font-(family-name:--font-heading) font-bold text-[2.5rem] text-foreground leading-[1.05] tracking-[-0.03em] md:text-[3.5rem]">
            Actualités et conseils
          </h1>
          <p className="mt-4 max-w-2xl text-body-lg text-muted-foreground">
            La sécurité privée, ses métiers, ses formations et les nouveautés WeSafe.
          </p>
        </header>

        <div className="mx-auto max-w-6xl px-6 pb-24">
          {articles === null ? (
            <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2 sm:gap-y-12 lg:grid-cols-3">
              {["a", "b", "c", "d", "e", "f"].map((k) => (
                <ArticleCardSkeleton key={k} />
              ))}
            </div>
          ) : articles.length === 0 ? (
            <div className="flex flex-col items-center py-24 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <Newspaper className="size-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="mt-4 font-semibold text-foreground">Aucun article pour le moment</p>
              <p className="mt-1 text-[0.875rem] text-muted-foreground">Les premiers articles arrivent bientôt.</p>
            </div>
          ) : (
            <>
              {categories.length > 1 && (
                <CategoryPills categories={categories} value={category} onChange={setCategory} />
              )}

              {featured && <FeaturedArticle article={featured} />}

              {rest.length > 0 && (
                <section aria-label={category ? `Articles : ${category}` : "Derniers articles"}>
                  {featured && (
                    <h2 className="mt-16 mb-6 font-semibold text-[1.375rem] text-foreground tracking-[-0.02em]">
                      Derniers articles
                    </h2>
                  )}
                  <motion.ul
                    key={category}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring.ui}
                    className={cn(
                      "grid gap-x-6 gap-y-6 sm:grid-cols-2 sm:gap-y-12 lg:grid-cols-3",
                      !featured && "mt-8",
                    )}
                  >
                    {rest.map((a) => (
                      <li key={a.id}>
                        <ArticleCard article={a} />
                      </li>
                    ))}
                  </motion.ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

/* ─── À la une : grande image et résumé côte à côte ─── */

function FeaturedArticle({ article }) {
  return (
    <Link
      href={`/blog/${article.slug}`}
      className="group mt-8 grid items-center gap-6 rounded-[28px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-4 focus-visible:ring-offset-background md:grid-cols-[1.4fr_1fr] md:gap-10"
    >
      <ArticleCover
        article={article}
        sizes="(min-width: 768px) 60vw, 100vw"
        priority
        className="aspect-[16/10] rounded-[28px]"
      />
      <div className="px-1">
        <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">
          {article.category ? `À la une · ${article.category}` : "À la une"}
        </p>
        <h2 className="mt-2 text-balance font-(family-name:--font-heading) font-bold text-[1.75rem] text-foreground leading-[1.12] tracking-[-0.025em] transition-colors group-hover:text-primary md:text-[2.25rem]">
          {article.title}
        </h2>
        {article.excerpt && (
          <p className="mt-4 line-clamp-4 text-[1rem] text-muted-foreground leading-relaxed">{article.excerpt}</p>
        )}
        <div className="mt-5">
          <ArticleMeta article={article} month="long" />
        </div>
      </div>
    </Link>
  );
}

/* ─── Catégories : pastille qui glisse (spring, interruptible) ─── */

function CategoryPills({ categories, value, onChange }) {
  const options = [{ key: "", label: "Tous" }, ...categories.map((c) => ({ key: c, label: c }))];
  return (
    <div
      {...{ role: "radiogroup", "aria-label": "Catégorie" }}
      className="-mx-6 flex gap-1 overflow-x-auto px-6 [scrollbar-width:none]"
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key || "all"}
            type="button"
            {...{ role: "radio", "aria-checked": active }}
            onClick={() => onChange(o.key)}
            className={cn(
              "relative h-9 shrink-0 rounded-full px-4 font-semibold text-[0.875rem] outline-none transition-colors [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70",
              active ? "text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId="blog-category"
                transition={spring.ui}
                className="absolute inset-0 rounded-full bg-foreground"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
