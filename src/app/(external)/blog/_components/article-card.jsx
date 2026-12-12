import Image from "next/image";
import Link from "next/link";

import { Newspaper } from "lucide-react";

import { articleDate } from "@/lib/blog";
import { cn } from "@/lib/utils";

/** Visuel d'un article (couverture ou aplat de marque), ratio fixe pour une grille régulière. */
export function ArticleCover({ article, sizes, priority, className }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[20px] bg-muted", className)}>
      {article.cover_image ? (
        <Image
          src={article.cover_image}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      ) : (
        <div className="flex size-full items-center justify-center bg-linear-to-br from-primary/15 via-primary/5 to-brand-accent/10">
          <Newspaper className="size-8 text-primary/40" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export function ArticleMeta({ article, month = "short" }) {
  return (
    <p className="text-[0.8125rem] text-muted-foreground">
      {[articleDate(article.published_at, month), article.reading_time && `${article.reading_time} min de lecture`]
        .filter(Boolean)
        .join(" · ")}
    </p>
  );
}

/** Carte d'article : image puis texte, sans cadre (style « newsroom »). */
export function ArticleCard({ article }) {
  return (
    <Link
      href={`/blog/${article.slug}`}
      className="group flex gap-4 rounded-[22px] outline-none sm:flex-col sm:gap-0 [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      <ArticleCover
        article={article}
        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 112px"
        className="aspect-square w-28 shrink-0 rounded-2xl sm:aspect-[16/10] sm:w-auto sm:rounded-[20px]"
      />
      <div className="min-w-0 py-0.5 sm:mt-4 sm:px-1 sm:py-0">
        {article.category && (
          <p className="font-semibold text-[0.75rem] text-primary tracking-[0.01em]">{article.category}</p>
        )}
        <h3 className="mt-1 line-clamp-3 font-semibold text-[1rem] sm:text-[1.125rem] text-foreground leading-snug tracking-[-0.015em] transition-colors group-hover:text-primary">
          {article.title}
        </h3>
        <div className="mt-1.5 sm:mt-2">
          <ArticleMeta article={article} />
        </div>
      </div>
    </Link>
  );
}

export function ArticleCardSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="aspect-[16/10] rounded-[20px] bg-muted" />
      <div className="mt-4 space-y-2 px-1">
        <div className="h-3 w-16 rounded-full bg-muted" />
        <div className="h-4 w-11/12 rounded-full bg-muted" />
        <div className="h-4 w-2/3 rounded-full bg-muted" />
        <div className="h-3 w-28 rounded-full bg-muted" />
      </div>
    </div>
  );
}
