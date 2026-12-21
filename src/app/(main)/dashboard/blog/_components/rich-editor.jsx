"use client";

import { useEffect, useRef, useState } from "react";

import {
  Bold,
  BookMarked,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageCircleQuestion,
  Pilcrow,
  Quote,
  ScrollText,
  Table,
  Unlink,
} from "lucide-react";

import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { ARTICLE_PROSE } from "@/lib/blog";
import { SECTION_TITLES, sectionKind } from "@/lib/blog-content";
import { cn } from "@/lib/utils";

/**
 * Éditeur de contenu (HTML) d'un article : barre d'outils collante dont les
 * boutons reflètent la sélection, collage nettoyé, rendu identique à la page
 * publique /blog/[slug].
 */

// Rendu des articles : partagé avec la page publique /blog/[slug]
export { ARTICLE_PROSE };

("text-base text-foreground leading-7 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:my-4 [&_blockquote]:border-primary/40 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_blockquote]:italic [&_em]:italic [&_i]:italic [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:font-bold [&_h2]:text-2xl [&_h2]:leading-tight [&_h2]:tracking-[-0.01em] [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-semibold [&_h3]:text-xl [&_li]:leading-7 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_ol]:text-muted-foreground [&_p]:my-4 [&_p]:text-muted-foreground [&_p]:leading-7 [&_strong]:font-semibold [&_strong]:text-foreground [&_b]:font-semibold [&_b]:text-foreground [&_ul]:my-4 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_ul]:text-muted-foreground [&>*:first-child]:mt-0");

// Balises conservées au collage ; les autres sont remplacées par leur contenu
const ALLOWED = new Set([
  "P",
  "H2",
  "H3",
  "STRONG",
  "B",
  "EM",
  "I",
  "UL",
  "OL",
  "LI",
  "A",
  "BLOCKQUOTE",
  "BR",
  // Tableaux collés depuis Google Docs, Word ou un tableur
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TH",
  "TD",
  "CAPTION",
]);
const RENAME = { H1: "H2", H4: "H3", H5: "H3", H6: "H3", DIV: "P" };

/** Nettoie du HTML collé (Word, Google Docs, pages web) : balises de base, aucun attribut sauf href. */
export function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const clean = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      clean(child);
      let tag = RENAME[child.tagName] ?? child.tagName;
      if (["SCRIPT", "STYLE", "META", "TITLE", "IFRAME", "OBJECT"].includes(tag)) {
        child.remove();
        continue;
      }
      if (!ALLOWED.has(tag)) {
        child.replaceWith(...child.childNodes);
        continue;
      }
      if (tag === "B") tag = "STRONG";
      if (tag === "I") tag = "EM";
      const el = doc.createElement(tag);
      if (tag === "A") {
        const href = child.getAttribute("href") ?? "";
        if (/^(https?:|mailto:|\/)/i.test(href)) el.setAttribute("href", href);
      }
      el.append(...child.childNodes);
      child.replaceWith(el);
    }
  };
  clean(doc.body);
  return doc.body.innerHTML;
}

/** Nombre de mots du contenu (pour le temps de lecture). */
export function countWords(html) {
  if (!html) return 0;
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
  return text.split(/\s+/).filter(Boolean).length;
}

const BLOCKS = [
  { key: "h2", icon: Heading2, label: "Titre de section" },
  { key: "h3", icon: Heading3, label: "Sous-titre" },
  { key: "p", icon: Pilcrow, label: "Paragraphe" },
  { key: "blockquote", icon: Quote, label: "Citation" },
];
const INLINE = [
  { key: "bold", icon: Bold, label: "Gras", shortcut: "⌘B" },
  { key: "italic", icon: Italic, label: "Italique", shortcut: "⌘I" },
];
/**
 * Blocs de structure (conventions lues par la page publique, src/lib/blog-content.js) :
 * le texte d'exemple est sélectionné à l'insertion, la frappe le remplace.
 */
const SECTIONS = [
  {
    kind: "summary",
    icon: ScrollText,
    label: "Bloc « En bref » (en tête, 40 à 60 mots)",
    html: `<h2>${SECTION_TITLES.summary}</h2><p>Réponse directe à la question du titre, en 40 à 60 mots.</p>`,
  },
  {
    kind: "faq",
    icon: MessageCircleQuestion,
    label: "Questions fréquentes (une question par sous-titre)",
    html: `<h2>${SECTION_TITLES.faq}</h2><h3>Question ?</h3><p>Réponse.</p>`,
  },
  {
    kind: "sources",
    icon: BookMarked,
    label: "Sources (en fin d'article)",
    html: `<h2>${SECTION_TITLES.sources}</h2><ul><li>Organisme, titre du document, date</li></ul>`,
  },
];

const TABLE_HTML =
  "<table><thead><tr><th>Colonne 1</th><th>Colonne 2</th><th>Colonne 3</th></tr></thead>" +
  "<tbody><tr><td>…</td><td>…</td><td>…</td></tr><tr><td>…</td><td>…</td><td>…</td></tr></tbody></table><p><br></p>";

const LISTS = [
  { key: "insertUnorderedList", icon: List, label: "Liste à puces" },
  { key: "insertOrderedList", icon: ListOrdered, label: "Liste numérotée" },
];

function ToolButton({ icon: Icon, label, shortcut, active, onPress }) {
  return (
    <button
      type="button"
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-label={label}
      aria-pressed={active}
      // mousedown : la sélection du texte est conservée
      onMouseDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95",
        active ? "bg-primary/12 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden="true" />;

export function RichEditor({ value, onChange, toolbarClassName }) {
  const editorRef = useRef(null);
  const savedRange = useRef(null);
  const [state, setState] = useState({ block: null, bold: false, italic: false, lists: {}, link: false });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  // Valeur externe (ouverture d'un autre article) : réécrit le DOM seulement si elle diffère
  useEffect(() => {
    const el = editorRef.current;
    if (el && el.innerHTML !== (value ?? "")) el.innerHTML = value ?? "";
  }, [value]);

  // État des boutons selon la sélection
  useEffect(() => {
    const update = () => {
      const el = editorRef.current;
      const sel = document.getSelection();
      if (!el || !sel?.anchorNode || !el.contains(sel.anchorNode)) return;
      const block = (document.queryCommandValue("formatBlock") || "p").toLowerCase().replace(/[<>]/g, "");
      let node = sel.anchorNode;
      let link = false;
      while (node && node !== el) {
        if (node.nodeName === "A") link = true;
        node = node.parentNode;
      }
      setState({
        block: block === "div" ? "p" : block,
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        lists: Object.fromEntries(LISTS.map((l) => [l.key, document.queryCommandState(l.key)])),
        link,
      });
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  const emit = () => onChange(editorRef.current?.innerHTML ?? "");

  const exec = (cmd, arg) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    emit();
  };

  /** Sélectionne le texte d'exemple d'un bloc inséré et l'amène à l'écran. */
  const selectPlaceholder = (node) => {
    if (!node) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    node.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  /**
   * Insère un bloc de structure à sa place : « En bref » en tête, FAQ avant les
   * sources, sources à la fin. Déjà présent : on s'y rend sans le dupliquer.
   */
  function insertSection({ kind, html }) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const headings = [...el.querySelectorAll("h2")];
    const existing = headings.find((h) => sectionKind(h.textContent) === kind);
    if (existing) {
      selectPlaceholder(existing.nextElementSibling ?? existing);
      return;
    }
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const heading = tpl.content.firstElementChild;
    const sources = headings.find((h) => sectionKind(h.textContent) === "sources");
    if (kind === "summary") el.prepend(tpl.content);
    else if (kind === "faq" && sources) sources.before(tpl.content);
    else el.append(tpl.content);
    emit();
    const target = heading.nextElementSibling;
    selectPlaceholder(target?.tagName === "UL" ? target.firstElementChild : target);
  }

  const toggleBlock = (key) => exec("formatBlock", state.block === key && key !== "p" ? "p" : key);

  function openLink() {
    const sel = document.getSelection();
    if (!sel?.rangeCount || !editorRef.current?.contains(sel.anchorNode)) {
      editorRef.current?.focus();
      return;
    }
    savedRange.current = sel.getRangeAt(0).cloneRange();
    setLinkUrl("https://");
    setLinkOpen(true);
  }

  function applyLink(e) {
    e.preventDefault();
    const url = linkUrl.trim();
    setLinkOpen(false);
    editorRef.current?.focus();
    const sel = document.getSelection();
    if (savedRange.current) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
    if (!/^(https?:\/\/.+|mailto:.+|\/.*)$/i.test(url)) return;
    if (sel.isCollapsed) {
      const a = document.createElement("a");
      a.href = url;
      a.textContent = url.replace(/^https?:\/\//, "");
      document.execCommand("insertHTML", false, a.outerHTML);
    } else {
      document.execCommand("createLink", false, url);
    }
    emit();
  }

  return (
    <div className="flex flex-col">
      <Popover open={linkOpen} onOpenChange={setLinkOpen}>
        <PopoverAnchor asChild>
          <div
            role="toolbar"
            aria-label="Mise en forme"
            className={cn(
              "z-10 flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-border/60 bg-background/80 p-1 shadow-xs backdrop-blur-xl",
              toolbarClassName,
            )}
          >
            {BLOCKS.map((b) => (
              <ToolButton
                key={b.key}
                icon={b.icon}
                label={b.label}
                shortcut={b.shortcut}
                active={state.block === b.key}
                onPress={() => toggleBlock(b.key)}
              />
            ))}
            <Divider />
            {INLINE.map((b) => (
              <ToolButton
                key={b.key}
                icon={b.icon}
                label={b.label}
                shortcut={b.shortcut}
                active={state[b.key]}
                onPress={() => exec(b.key)}
              />
            ))}
            <Divider />
            {LISTS.map((b) => (
              <ToolButton
                key={b.key}
                icon={b.icon}
                label={b.label}
                shortcut={b.shortcut}
                active={!!state.lists[b.key]}
                onPress={() => exec(b.key)}
              />
            ))}
            <Divider />
            <ToolButton icon={Table} label="Insérer un tableau" onPress={() => exec("insertHTML", TABLE_HTML)} />
            {SECTIONS.map((b) => (
              <ToolButton key={b.kind} icon={b.icon} label={b.label} onPress={() => insertSection(b)} />
            ))}
            <Divider />
            {state.link ? (
              <ToolButton icon={Unlink} label="Retirer le lien" active onPress={() => exec("unlink")} />
            ) : (
              <ToolButton icon={Link2} label="Ajouter un lien" onPress={openLink} />
            )}
          </div>
        </PopoverAnchor>
        <PopoverContent align="end" className="w-80 rounded-2xl p-3" onOpenAutoFocus={(e) => e.preventDefault()}>
          <form onSubmit={applyLink} className="flex flex-col gap-2">
            <label htmlFor="article-link" className="px-1 font-medium text-sm">
              Adresse du lien
            </label>
            <input
              id="article-link"
              // biome-ignore lint/a11y/noAutofocus: champ unique du popover
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://"
              className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setLinkOpen(false)}
                className="h-8 rounded-full px-3 font-medium text-sm hover:bg-muted active:opacity-60"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="h-8 rounded-full bg-primary px-4 font-medium text-primary-foreground text-sm active:scale-[0.97]"
              >
                Ajouter
              </button>
            </div>
          </form>
        </PopoverContent>
      </Popover>

      {/* biome-ignore lint/a11y/useSemanticElements: zone d'édition riche (contentEditable) */}
      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label="Contenu de l'article"
        tabIndex={0}
        contentEditable
        suppressContentEditableWarning
        onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
        onInput={() => {
          // Premier texte saisi hors paragraphe : on l'enveloppe dans un <p>
          const first = editorRef.current?.firstChild;
          if (first?.nodeType === Node.TEXT_NODE && first.textContent.trim()) {
            document.execCommand("formatBlock", false, "p");
          }
          emit();
        }}
        onPaste={(e) => {
          const html = e.clipboardData.getData("text/html");
          const text = e.clipboardData.getData("text/plain");
          e.preventDefault();
          if (html) document.execCommand("insertHTML", false, sanitizeHtml(html));
          else document.execCommand("insertText", false, text);
          emit();
        }}
        data-placeholder="Commencez à rédiger votre article…"
        className={cn(
          ARTICLE_PROSE,
          "min-h-80 py-6 outline-none empty:before:pointer-events-none empty:before:text-muted-foreground/70 empty:before:content-[attr(data-placeholder)]",
        )}
      />
    </div>
  );
}
