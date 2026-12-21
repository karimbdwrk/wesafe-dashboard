"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { Pill } from "@/app/(main)/dashboard/_components/space-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { refreshPublicBlog } from "@/lib/blog";
import { articleStructureHints, SUMMARY_WORDS } from "@/lib/blog-content";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { countWords, RichEditor } from "./rich-editor";

/**
 * Éditeur d'article plein écran : la page telle qu'elle sera lue (couverture,
 * titre, chapô, contenu) à gauche, les réglages de publication à droite.
 */

const WORDS_PER_MINUTE = 200;
const SITE = "wesafeapp.fr";

export function toSlug(str) {
  return (str ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

const capSentence = (v) => (v ? v.charAt(0).toUpperCase() + v.slice(1) : v);

const inputClass =
  "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm shadow-xs outline-none transition-[box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive";

function fromArticle(a) {
  return {
    title: a?.title ?? "",
    slug: a?.slug ?? "",
    excerpt: a?.excerpt ?? "",
    content: a?.content ?? "",
    cover_image: a?.cover_image ?? "",
    author: a?.author ?? "",
    category: a?.category ?? "",
    reading_time: a?.reading_time ? String(a.reading_time) : "",
  };
}

function Field({ label, htmlFor, hint, error, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="px-1 font-medium text-sm">
        {label}
      </label>
      {children}
      {error ? (
        <p className="px-1 text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="px-1 text-muted-foreground text-xs">{hint}</p>
      )}
    </div>
  );
}

function CoverPicker({ value, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  async function upload(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choisissez une image (JPG, PNG, WebP…).");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filename = `cover-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("articles").upload(filename, file, { upsert: true });
    setUploading(false);
    if (error) {
      toast.error("L'image n'a pas pu être envoyée.", { description: error.message });
      return;
    }
    onChange(supabase.storage.from("articles").getPublicUrl(filename).data.publicUrl);
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: zone de dépôt ; le bouton intérieur reste l'accès clavier
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        upload(e.dataTransfer.files[0]);
      }}
      className={cn(
        "group relative aspect-[2/1] w-full overflow-hidden rounded-2xl bg-muted transition-shadow",
        dragging && "ring-2 ring-primary ring-offset-2 ring-offset-background",
      )}
    >
      {value ? (
        // biome-ignore lint/performance/noImgElement: image Supabase Storage
        <img src={value} alt="" className="size-full object-cover" />
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground outline-none transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <ImagePlus className="size-7" aria-hidden="true" />
          <span className="font-medium text-sm">Ajouter une image de couverture</span>
          <span className="text-xs">Glissez une image ici ou cliquez · format paysage conseillé</span>
        </button>
      )}
      {uploading && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/70 font-medium text-sm backdrop-blur-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Envoi de l'image…
        </div>
      )}
      {value && !uploading && (
        <div className="absolute right-3 bottom-3 flex gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="h-8 rounded-full bg-black/55 px-3.5 font-medium text-sm text-white backdrop-blur-md outline-none transition-[background,transform] hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-white/70 active:scale-95"
          >
            Changer
          </button>
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Retirer l'image"
            className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md outline-none transition-[background,transform] hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-white/70 active:scale-95"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Zone de texte sans bordure qui s'agrandit avec son contenu (titre, chapô). */
function BareTextarea({ className, onEnter, ...props }) {
  return (
    <textarea
      rows={1}
      onKeyDown={(e) => {
        if (e.key === "Enter" && onEnter) {
          e.preventDefault();
          onEnter();
        }
      }}
      className={cn(
        "field-sizing-content w-full resize-none bg-transparent outline-none placeholder:text-muted-foreground/60",
        className,
      )}
      {...props}
    />
  );
}

export function ArticleEditor({ open, article, categories, onOpenChange, onSaved }) {
  const access = useAdminAccess();
  const isEdit = !!article?.id;
  const initial = useMemo(() => fromArticle(article), [article]);
  const [values, setValues] = useState(initial);
  // Adresse calculée depuis le titre tant qu'elle n'a pas été modifiée (jamais pour un article existant)
  const [slugLocked, setSlugLocked] = useState(isEdit);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const excerptRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setValues(initial);
    setSlugLocked(isEdit);
    setErrors({});
  }, [open, initial, isEdit]);

  const dirty = Object.keys(initial).some((k) => initial[k] !== values[k]);
  const words = useMemo(() => countWords(values.content), [values.content]);
  const structure = useMemo(() => articleStructureHints(values.content), [values.content]);
  const estimate = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  const published = !!article?.published;

  const set = (key) => (v) => {
    setValues((prev) => {
      const next = { ...prev, [key]: v };
      if (key === "title" && !slugLocked) next.slug = toSlug(v);
      return next;
    });
    if (errors[key] || (key === "title" && errors.slug)) setErrors((e) => ({ ...e, [key]: null, slug: null }));
  };

  function validate() {
    const e = {};
    if (values.title.trim().length < 3) e.title = "Donnez un titre d'au moins 3 caractères.";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values.slug)) e.slug = "Lettres minuscules, chiffres et tirets uniquement.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function save(publish) {
    if (saving || !validate()) return;
    setSaving(publish ? "publish" : "save");
    const payload = {
      title: values.title.trim(),
      slug: values.slug,
      excerpt: values.excerpt.trim() || null,
      content: values.content || null,
      cover_image: values.cover_image || null,
      author: values.author.trim() || null,
      category: values.category.trim() || null,
      reading_time: Number(values.reading_time) || (words ? estimate : null),
      published: publish,
      published_at: publish ? (article?.published_at ?? new Date().toISOString()) : null,
    };
    const { data, error } = isEdit
      ? await supabase.from("articles").update(payload).eq("id", article.id).select().single()
      : await supabase.from("articles").insert([payload]).select().single();
    setSaving(null);

    if (error) {
      if (error.code === "23505") {
        setErrors({ slug: "Cette adresse est déjà utilisée par un autre article." });
        return;
      }
      toast.error("L'article n'a pas été enregistré.", { description: error.message });
      return;
    }
    toast.success(
      publish && !published ? "Article publié" : !publish && published ? "Article repassé en brouillon" : "Enregistré",
    );
    // Ancienne adresse aussi : si le slug a changé, l'ancienne page doit disparaître
    refreshPublicBlog(data.slug, article?.slug);
    onSaved(data);
    onOpenChange(false);
  }

  function requestClose() {
    if (dirty && !saving) setConfirmClose(true);
    else onOpenChange(false);
  }

  // ⌘S / Ctrl+S : enregistre sans changer le statut
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        save(published);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Publier / dépublier : droit « Valider » du blog (super admin : toujours)
  const canPublish = can(access, "blog", "validate");
  const publishHint = canPublish ? undefined : "Droit « Valider » sur le blog requis";
  const secondary = published ? "Repasser en brouillon" : "Enregistrer le brouillon";
  const primary = published ? "Mettre à jour" : "Publier";

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            requestClose();
          }}
          className="top-2 left-2 flex h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-border/60 p-0 sm:top-4 sm:left-4 sm:h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:max-w-none"
        >
          {/* Barre d'actions */}
          <header className="flex shrink-0 items-center gap-3 border-border/60 border-b px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={requestClose}
              className="h-9 rounded-full px-3 font-medium text-primary text-sm outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60"
            >
              Fermer
            </button>
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
              <DialogTitle className="truncate font-semibold text-[0.9375rem]">
                {isEdit ? values.title || "Sans titre" : "Nouvel article"}
              </DialogTitle>
              <Pill
                className={cn(
                  "hidden sm:inline-flex",
                  published ? "bg-green-500/12 text-green-700 dark:text-green-400" : "bg-muted text-muted-foreground",
                )}
              >
                {published ? "Publié" : "Brouillon"}
              </Pill>
              <DialogDescription className="sr-only">
                Rédigez l'article puis publiez-le sur le blog de WeSafe.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="hidden text-muted-foreground text-xs lg:inline">
                {dirty ? "Modifications non enregistrées" : ""}
              </span>
              <button
                type="button"
                disabled={!!saving || (published && !canPublish)}
                title={published ? publishHint : undefined}
                onClick={() => save(false)}
                className="hidden h-9 rounded-full px-4 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60 disabled:opacity-40 sm:block"
              >
                {saving === "save" ? "Enregistrement…" : secondary}
              </button>
              <button
                type="button"
                disabled={!!saving || (!published && !canPublish)}
                title={published ? undefined : publishHint}
                onClick={() => save(true)}
                className="flex h-9 min-w-28 items-center justify-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm shadow-xs outline-none transition-[opacity,transform] focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] disabled:opacity-40"
              >
                {saving === "publish" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {primary}
              </button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
            {/* Page de l'article */}
            <main className="min-w-0 flex-1 lg:overflow-y-auto">
              <div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-8 sm:px-10">
                <CoverPicker value={values.cover_image} onChange={set("cover_image")} />
                <div className="flex flex-col gap-3">
                  {values.category && <span className="font-semibold text-primary text-sm">{values.category}</span>}
                  <BareTextarea
                    value={values.title}
                    onChange={(e) => set("title")(capSentence(e.target.value.replace(/\n/g, " ")))}
                    onEnter={() => excerptRef.current?.focus()}
                    placeholder="Titre de l'article"
                    aria-label="Titre"
                    aria-invalid={!!errors.title}
                    className="font-bold text-3xl leading-tight tracking-[-0.02em] sm:text-4xl"
                  />
                  {errors.title && (
                    <p className="text-destructive text-sm" role="alert">
                      {errors.title}
                    </p>
                  )}
                  <BareTextarea
                    ref={excerptRef}
                    value={values.excerpt}
                    onChange={(e) => set("excerpt")(capSentence(e.target.value))}
                    placeholder="Chapô : une ou deux phrases qui donnent envie de lire (affichées dans la liste des articles)"
                    aria-label="Extrait"
                    className="text-lg text-muted-foreground leading-relaxed"
                  />
                </div>
                <RichEditor
                  value={values.content}
                  onChange={set("content")}
                  toolbarClassName="sticky top-3 w-fit lg:top-4"
                />
              </div>
            </main>

            {/* Réglages */}
            <aside
              aria-label="Réglages de l'article"
              className="flex shrink-0 flex-col gap-6 border-border/60 border-t bg-muted/30 px-5 py-6 sm:px-6 lg:w-80 lg:overflow-y-auto lg:border-t-0 lg:border-l"
            >
              <Field
                label="Adresse"
                htmlFor="article-slug"
                error={errors.slug}
                hint={
                  published
                    ? "Changer l'adresse d'un article publié casse les liens déjà partagés."
                    : slugLocked
                      ? null
                      : "Créée à partir du titre."
                }
              >
                <div className="flex items-center rounded-xl border border-input bg-background shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
                  <span className="shrink-0 pl-3 text-muted-foreground text-sm">/blog/</span>
                  <input
                    id="article-slug"
                    value={values.slug}
                    aria-invalid={!!errors.slug}
                    onChange={(e) => {
                      setSlugLocked(true);
                      set("slug")(toSlug(e.target.value).slice(0, 120));
                    }}
                    onBlur={() => setValues((v) => ({ ...v, slug: toSlug(v.slug).replace(/^-|-$/g, "") }))}
                    placeholder="mon-article"
                    className="h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
                  />
                </div>
                <p className="truncate px-1 text-muted-foreground text-xs">
                  {SITE}/blog/{values.slug || "…"}
                </p>
              </Field>

              <Field label="Catégorie" htmlFor="article-category">
                <input
                  id="article-category"
                  list="article-categories"
                  value={values.category}
                  onChange={(e) => set("category")(capSentence(e.target.value))}
                  placeholder="Métiers, Formation…"
                  className={inputClass}
                />
                <datalist id="article-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>

              <Field label="Auteur" htmlFor="article-author">
                <input
                  id="article-author"
                  value={values.author}
                  onChange={(e) => set("author")(e.target.value)}
                  placeholder="Équipe WeSafe"
                  className={inputClass}
                />
              </Field>

              <Field
                label="Temps de lecture"
                htmlFor="article-reading"
                hint={
                  words
                    ? `${words.toLocaleString("fr-FR")} mots · environ ${estimate} min${values.reading_time ? "" : ", utilisé si vide"}`
                    : "Calculé à partir du contenu si vide."
                }
              >
                <div className="relative">
                  <input
                    id="article-reading"
                    inputMode="numeric"
                    value={values.reading_time}
                    onChange={(e) => set("reading_time")(e.target.value.replace(/\D/g, "").slice(0, 3))}
                    placeholder={String(estimate)}
                    className={cn(inputClass, "pr-12 tabular-nums")}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground text-sm">
                    min
                  </span>
                </div>
              </Field>

              <StructureHints structure={structure} />

              {/* Petits écrans : l'action secondaire n'a pas de place dans la barre du haut */}
              <button
                type="button"
                disabled={!!saving || (published && !canPublish)}
                title={published ? publishHint : undefined}
                onClick={() => save(false)}
                className="h-10 rounded-full border border-border bg-background font-medium text-sm outline-none active:opacity-60 disabled:opacity-40 sm:hidden"
              >
                {saving === "save" ? "Enregistrement…" : secondary}
              </button>

              {isEdit && article.published_at && (
                <p className="px-1 text-muted-foreground text-xs">
                  Publié le{" "}
                  {new Date(article.published_at).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
            </aside>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Abandonner les modifications ?</AlertDialogTitle>
            <AlertDialogDescription>Vos changements sur cet article ne seront pas enregistrés.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la rédaction</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmClose(false);
                onOpenChange(false);
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Abandonner
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * Bilan de la structure lue par la page publique (src/lib/blog-content.js) :
 * blocs ajoutés avec les boutons de la barre d'outils de l'éditeur.
 */
function StructureHints({ structure }) {
  const { summaryWords, sections, faq, sources } = structure;
  const summaryOk = summaryWords != null && summaryWords >= SUMMARY_WORDS.min && summaryWords <= SUMMARY_WORDS.max;
  const rows = [
    {
      label: "En bref",
      ok: summaryOk,
      value:
        summaryWords == null
          ? "absent"
          : `${summaryWords} mots${summaryOk ? "" : ` (${SUMMARY_WORDS.min} à ${SUMMARY_WORDS.max} conseillés)`}`,
    },
    {
      label: "Sommaire",
      ok: sections >= 3,
      value: sections >= 3 ? `${sections} sections` : `${sections} section${sections > 1 ? "s" : ""} (affiché dès 3)`,
    },
    { label: "Questions fréquentes", ok: faq > 0, value: faq ? `${faq} question${faq > 1 ? "s" : ""}` : "aucune" },
    { label: "Sources", ok: sources, value: sources ? "présentes" : "absentes" },
  ];
  return (
    <div className="rounded-2xl border border-border/60 px-3.5 py-3">
      <p className="font-medium text-sm">Structure</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn("size-1.5 rounded-full", row.ok ? "bg-emerald-500" : "bg-muted-foreground/40")}
              />
              {row.label}
            </span>
            <span className={cn("text-right tabular-nums", row.ok ? "text-foreground" : "text-muted-foreground")}>
              {row.value}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[0.6875rem] text-muted-foreground leading-snug">
        Ajoutez ces blocs avec les boutons de la barre d&apos;outils de l&apos;éditeur.
      </p>
    </div>
  );
}
