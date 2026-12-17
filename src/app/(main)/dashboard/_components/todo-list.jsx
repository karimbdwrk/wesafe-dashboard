"use client";

import { useEffect, useRef, useState } from "react";

import { CalendarDays, Check, ChevronDown, Flag, Plus, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { DuePicker, formatDay } from "./due-picker";
import { useNow } from "./live-clock";
import { SectionTitle, Segmented } from "./space-ui";

/*
 * Liste de tâches personnelle de l'accueil (entreprise, centre, super admin).
 * Table `dashboard_todos` (migrations 20270107090000 et 20270108090000 de wesafe-app) :
 * chaque compte ne voit que ses tâches (RLS). Échéance facultative (date, puis heure),
 * 4 priorités qui sont aussi les 4 cases de la matrice d'Eisenhower.
 * Tout est optimiste : l'interface répond tout de suite et revient en arrière si la base refuse.
 */

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };
const MAX_LENGTH = 200;
const FIELDS = "id, title, done, priority, due_date, due_time, created_at, completed_at";
const VIEW_KEY = "wesafe.todos.view";
const EMPTY_META = { priority: null, due_date: null, due_time: null };

/** Priorités = cases de la matrice (colonnes : urgent / pas urgent ; lignes : important / pas important). */
export const PRIORITIES = {
  1: {
    label: "Urgent et important",
    action: "Faire",
    dot: "bg-red-500",
    text: "text-red-600 dark:text-red-400",
    tint: "bg-red-500/[0.05] dark:bg-red-500/[0.08]",
  },
  2: {
    label: "Important, pas urgent",
    action: "Planifier",
    dot: "bg-blue-500",
    text: "text-blue-600 dark:text-blue-400",
    tint: "bg-blue-500/[0.05] dark:bg-blue-500/[0.08]",
  },
  3: {
    label: "Urgent, pas important",
    action: "Traiter vite",
    dot: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
    tint: "bg-amber-500/[0.06] dark:bg-amber-500/[0.08]",
  },
  4: {
    label: "Ni urgent ni important",
    action: "Plus tard",
    dot: "bg-zinc-400",
    text: "text-muted-foreground",
    tint: "bg-muted/40",
  },
};
const LEVELS = [1, 2, 3, 4];

const isMissingTable = (error) => error?.code === "PGRST205" || error?.code === "42P01";
const hhmm = (time) => (time ? time.slice(0, 5) : null);

// ─── Échéances ───────────────────────────────────────────────────────────────

const toDay = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const dayDiff = (iso, now) => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((toDay(iso) - today) / 864e5);
};

function dueState(todo, now) {
  if (!todo.due_date || !now) return null;
  const diff = dayDiff(todo.due_date, now);
  const time = hhmm(todo.due_time);
  const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const overdue = !todo.done && (diff < 0 || (diff === 0 && time != null && time < nowHHMM));
  const label = `${formatDay(todo.due_date, now)}${time ? ` · ${time}` : ""}`;
  return { label, overdue, today: diff === 0 };
}

/** Ordre : priorité, puis échéance la plus proche, puis ancienneté. */
function compareTodos(a, b) {
  const pa = a.priority ?? 5;
  const pb = b.priority ?? 5;
  if (pa !== pb) return pa - pb;
  const da = a.due_date ? `${a.due_date}T${hhmm(a.due_time) ?? "99:99"}` : "9999";
  const db = b.due_date ? `${b.due_date}T${hhmm(b.due_time) ?? "99:99"}` : "9999";
  if (da !== db) return da.localeCompare(db);
  return a.created_at.localeCompare(b.created_at);
}

// ─── Liste ───────────────────────────────────────────────────────────────────

export function TodoList({ className }) {
  const [todos, setTodos] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [view, setView] = useState("list");
  const [editing, setEditing] = useState(null);
  const now = useNow();

  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved === "list" || saved === "matrix") setView(saved);
  }, []);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("dashboard_todos")
      .select(FIELDS)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setUnavailable(true);
          if (!isMissingTable(error)) toast.error("Impossible de charger vos tâches.");
          setTodos([]);
          return;
        }
        setTodos(data ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeView = (next) => {
    setView(next);
    setEditing(null);
    localStorage.setItem(VIEW_KEY, next);
  };

  const open = (todos ?? []).filter((t) => !t.done).sort(compareTodos);
  const done = (todos ?? [])
    .filter((t) => t.done)
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));

  async function add(fields) {
    const temp = {
      id: `tmp-${Date.now()}`,
      done: false,
      ...EMPTY_META,
      created_at: new Date().toISOString(),
      completed_at: null,
      pending: true,
      ...fields,
    };
    setTodos((list) => [...list, temp]);
    const { data, error } = await supabase.from("dashboard_todos").insert(fields).select(FIELDS).single();
    if (error) {
      setTodos((list) => list.filter((t) => t.id !== temp.id));
      toast.error(error.code === "P0001" ? error.message : "La tâche n'a pas pu être ajoutée.");
      return false;
    }
    setTodos((list) => list.map((t) => (t.id === temp.id ? data : t)));
    return true;
  }

  async function patch(todo, changes) {
    const local = { ...changes };
    if ("done" in changes) local.completed_at = changes.done ? new Date().toISOString() : null;
    setTodos((list) => list.map((t) => (t.id === todo.id ? { ...t, ...local } : t)));
    const { error } = await supabase.from("dashboard_todos").update(changes).eq("id", todo.id);
    if (error) {
      setTodos((list) => list.map((t) => (t.id === todo.id ? todo : t)));
      toast.error("La tâche n'a pas pu être mise à jour.");
    }
  }

  async function remove(todo) {
    setEditing(null);
    setTodos((list) => list.filter((t) => t.id !== todo.id));
    const { error } = await supabase.from("dashboard_todos").delete().eq("id", todo.id);
    if (error) {
      setTodos((list) => [...list, todo]);
      toast.error("La tâche n'a pas pu être supprimée.");
      return;
    }
    // Annulation possible : on recrée la tâche à l'identique
    toast("Tâche supprimée", {
      action: {
        label: "Annuler",
        onClick: async () => {
          const { title, done: wasDone, priority, due_date, due_time, created_at } = todo;
          const { data, error: err } = await supabase
            .from("dashboard_todos")
            .insert({ title, done: wasDone, priority, due_date, due_time, created_at })
            .select(FIELDS)
            .single();
          if (err) toast.error("Impossible de restaurer la tâche.");
          else setTodos((list) => [...list, data]);
        },
      },
    });
  }

  async function clearDone() {
    const ids = done.map((t) => t.id);
    const previous = todos;
    setTodos((list) => list.filter((t) => !t.done));
    setShowDone(false);
    const { error } = await supabase.from("dashboard_todos").delete().in("id", ids);
    if (error) {
      setTodos(previous);
      toast.error("Les tâches terminées n'ont pas pu être effacées.");
    }
  }

  const rowProps = {
    now,
    onPatch: patch,
    onRemove: remove,
    editingId: editing,
    onEdit: (id) => setEditing((current) => (current === id ? null : id)),
  };

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      <section className={cn("flex flex-col gap-3", className)} aria-labelledby="todo-title">
        <SectionTitle
          action={
            <span className="flex items-center gap-3">
              {todos && open.length > 0 && (
                <span className="hidden text-muted-foreground text-sm tabular-nums sm:inline">
                  {open.length} à faire
                </span>
              )}
              <Segmented
                label="Affichage des tâches"
                value={view}
                onChange={changeView}
                options={[
                  { key: "list", label: "Liste" },
                  { key: "matrix", label: "Matrice" },
                ]}
              />
            </span>
          }
        >
          <span id="todo-title">Mes tâches</span>
        </SectionTitle>

        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs">
          <Composer disabled={unavailable || !todos} unavailable={unavailable} onAdd={add} now={now} />

          {!todos ? (
            <div className="space-y-3 border-border/60 border-t px-4 py-4">
              <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            </div>
          ) : view === "list" ? (
            <>
              <ul>
                <AnimatePresence initial={false}>
                  {open.map((todo) => (
                    <TodoRow key={todo.id} todo={todo} {...rowProps} />
                  ))}
                </AnimatePresence>
              </ul>
              {open.length === 0 && !unavailable && (
                <p className="border-border/60 border-t px-4 py-4 text-muted-foreground text-sm">
                  {done.length
                    ? "Tout est fait. Bien joué !"
                    : "Rien à faire pour l'instant. Notez ici vos prochaines actions."}
                </p>
              )}
            </>
          ) : (
            <Matrix open={open} onAdd={add} onPatch={patch} rowProps={rowProps} disabled={unavailable} />
          )}

          {done.length > 0 && (
            <div className="border-border/60 border-t">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setShowDone((v) => !v)}
                  aria-expanded={showDone}
                  className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-1 text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-60"
                >
                  <ChevronDown
                    className={cn("size-4 transition-transform duration-200", !showDone && "-rotate-90")}
                    aria-hidden="true"
                  />
                  {done.length === 1 ? "1 terminée" : `${done.length} terminées`}
                </button>
                {showDone && (
                  <button
                    type="button"
                    onClick={clearDone}
                    className="rounded-md px-1 py-1 text-primary text-sm outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-60"
                  >
                    Effacer
                  </button>
                )}
              </div>
              <AnimatePresence initial={false}>
                {showDone && (
                  <motion.ul
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <AnimatePresence initial={false}>
                      {done.map((todo) => (
                        <TodoRow key={todo.id} todo={todo} {...rowProps} />
                      ))}
                    </AnimatePresence>
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>
    </MotionConfig>
  );
}

// ─── Saisie ──────────────────────────────────────────────────────────────────

/** Saisie : Entrée pour ajouter ; date, heure et priorité apparaissent dès qu'on écrit. */
function Composer({ disabled, unavailable, onAdd, now }) {
  const [title, setTitle] = useState("");
  const [meta, setMeta] = useState(EMPTY_META);
  const inputRef = useRef(null);
  const showMeta = Boolean(title.trim() || meta.priority || meta.due_date);

  async function submit(e) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const fields = { title: clean, ...meta };
    setTitle("");
    setMeta(EMPTY_META);
    const ok = await onAdd(fields);
    if (!ok) {
      setTitle(clean);
      setMeta({ priority: fields.priority, due_date: fields.due_date, due_time: fields.due_time });
    }
    inputRef.current?.focus();
  }

  return (
    <form onSubmit={submit} className="px-4 py-2.5">
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!title.trim() || disabled}
          aria-label="Ajouter la tâche"
          className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none transition-[opacity,transform] duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-90 disabled:bg-muted disabled:text-muted-foreground"
        >
          <Plus className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, MAX_LENGTH))}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setTitle("");
              setMeta(EMPTY_META);
            }
          }}
          disabled={disabled}
          placeholder={unavailable ? "Liste de tâches indisponible pour le moment" : "Ajouter une tâche…"}
          aria-label="Nouvelle tâche"
          maxLength={MAX_LENGTH}
          className="h-9 min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
        />
      </div>
      <AnimatePresence initial={false}>
        {showMeta && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 pb-1 pl-[34px]">
              <DuePicker
                date={meta.due_date}
                time={meta.due_time}
                now={now}
                onChange={(changes) => setMeta((m) => ({ ...m, ...changes }))}
              />
              <PriorityPicker value={meta.priority} onChange={(priority) => setMeta((m) => ({ ...m, priority }))} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}

// ─── Ligne ───────────────────────────────────────────────────────────────────

function TodoRow({ todo, now, onPatch, onRemove, editingId, onEdit, compact = false, draggable = false }) {
  const due = dueState(todo, now);
  const priority = PRIORITIES[todo.priority];
  const editing = editingId === todo.id;
  const canDrag = draggable && !editing && !todo.pending;

  return (
    <motion.li
      layout="position"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="overflow-hidden"
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: glisser à la souris en raccourci ; au clavier et au doigt, la priorité se choisit dans l'édition */}
      <div
        draggable={canDrag}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/x-todo", todo.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        className={cn(
          "group/todo border-border/60 border-t",
          canDrag && "cursor-grab active:cursor-grabbing",
          editing && "bg-muted/40",
        )}
      >
        <div className={cn("flex items-start gap-3 px-4", compact ? "py-2" : "py-2.5")}>
          {/* biome-ignore lint/a11y/useSemanticElements: case ronde animée, état exposé par aria-checked */}
          <button
            type="button"
            role="checkbox"
            aria-checked={todo.done}
            aria-label={todo.done ? `Marquer « ${todo.title} » comme à faire` : `Marquer « ${todo.title} » comme faite`}
            disabled={todo.pending}
            onClick={() => onPatch(todo, { done: !todo.done })}
            className={cn(
              "mt-1 flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] outline-none transition-[background-color,border-color,transform] duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-90",
              todo.done
                ? "border-primary bg-primary text-primary-foreground"
                : priority && todo.priority < 4
                  ? cn("border-current hover:opacity-80", priority.text)
                  : "border-muted-foreground/40 hover:border-primary",
            )}
          >
            <AnimatePresence initial={false}>
              {todo.done && (
                <motion.span
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          {/* Appui sur le texte : ouvre l'édition (titre, échéance, priorité) */}
          <button
            type="button"
            onClick={() => !todo.pending && onEdit(todo.id)}
            aria-expanded={editing}
            className="min-w-0 flex-1 rounded-md py-1 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <span
              className={cn(
                "block break-words text-[0.9375rem] leading-snug transition-colors duration-200",
                todo.done && "text-muted-foreground line-through decoration-muted-foreground/50",
                todo.pending && "opacity-60",
              )}
            >
              {todo.title}
            </span>
            {(due || (priority && !compact)) && (
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.8125rem]">
                {due && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 tabular-nums",
                      due.overdue
                        ? "font-medium text-red-600 dark:text-red-400"
                        : due.today && !todo.done
                          ? "text-primary"
                          : "text-muted-foreground",
                    )}
                  >
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {due.label}
                    {due.overdue && <span className="sr-only">(en retard)</span>}
                  </span>
                )}
                {priority && !compact && (
                  <span className={cn("inline-flex items-center gap-1", priority.text)}>
                    <Flag className="size-3.5" aria-hidden="true" />P{todo.priority} · {priority.action}
                  </span>
                )}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onRemove(todo)}
            disabled={todo.pending}
            aria-label={`Supprimer « ${todo.title} »`}
            className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-[opacity,background-color] duration-100 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:bg-foreground/10 group-hover/todo:opacity-100 [@media(hover:hover)]:opacity-0"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <AnimatePresence initial={false}>
          {editing && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <TodoEditor todo={todo} now={now} onPatch={onPatch} onClose={() => onEdit(todo.id)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}

/** Édition en place : chaque changement est enregistré tout de suite. */
function TodoEditor({ todo, now, onPatch, onClose }) {
  const [title, setTitle] = useState(todo.title);

  const saveTitle = () => {
    const clean = title.trim();
    if (!clean) setTitle(todo.title);
    else if (clean !== todo.title) onPatch(todo, { title: clean });
  };

  return (
    <div className="flex flex-col gap-2.5 pr-4 pb-3 pl-[50px]">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value.slice(0, MAX_LENGTH))}
        onBlur={saveTitle}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            saveTitle();
            onClose();
          }
          if (e.key === "Escape") {
            setTitle(todo.title);
            onClose();
          }
        }}
        aria-label="Titre de la tâche"
        maxLength={MAX_LENGTH}
        className="h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <DuePicker
          date={todo.due_date}
          time={hhmm(todo.due_time)}
          now={now}
          onChange={(changes) => onPatch(todo, changes)}
        />
        <PriorityPicker value={todo.priority} onChange={(priority) => onPatch(todo, { priority })} />
      </div>
    </div>
  );
}

// ─── Champs ──────────────────────────────────────────────────────────────────

const CHIP =
  "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[0.8125rem] outline-none transition-[background-color,border-color,transform] duration-100 [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.96]";

function PriorityPicker({ value, onChange }) {
  const current = PRIORITIES[value];
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={current ? `Priorité ${value} : ${current.label}. Modifier` : "Choisir une priorité"}
          className={cn(
            CHIP,
            current
              ? cn("border-transparent", current.tint, current.text)
              : "border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          <Flag className="size-3.5" aria-hidden="true" />
          {current ? `P${value} · ${current.action}` : "Priorité"}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {LEVELS.map((level) => {
          const p = PRIORITIES[level];
          return (
            <DropdownMenuItem key={level} onSelect={() => onChange(level)} className="items-start gap-2.5 py-2">
              <Flag className={cn("mt-0.5 size-4", p.text)} aria-hidden="true" />
              <span className="flex-1">
                <span className="block font-medium">
                  P{level} · {p.action}
                </span>
                <span className="block text-muted-foreground text-xs">{p.label}</span>
              </span>
              {value === level && <Check className="mt-0.5 size-4" aria-hidden="true" />}
            </DropdownMenuItem>
          );
        })}
        {value != null && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onChange(null)} className="text-muted-foreground">
              Sans priorité
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ─── Matrice d'Eisenhower ────────────────────────────────────────────────────

/**
 * Colonnes : urgent / pas urgent ; lignes : important / pas important.
 * Glisser une tâche d'une case à l'autre change sa priorité (souris) ;
 * au doigt, l'appui sur la tâche ouvre son édition, avec le choix de priorité.
 */
function Matrix({ open, onAdd, onPatch, rowProps, disabled }) {
  // Case survolée pendant un glisser : 1 à 4, ou "none" pour « À classer »
  const [over, setOver] = useState(null);
  const unsorted = open.filter((t) => t.priority == null);

  const dropProps = (zone) => ({
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes("text/x-todo")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setOver(zone);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOver((o) => (o === zone ? null : o));
    },
    onDrop: (e) => {
      e.preventDefault();
      setOver(null);
      const priority = zone === "none" ? null : zone;
      const todo = open.find((t) => t.id === e.dataTransfer.getData("text/x-todo"));
      if (todo && todo.priority !== priority) onPatch(todo, { priority });
    },
  });

  return (
    <div className="border-border/60 border-t p-3 sm:p-4">
      {unsorted.length > 0 && (
        <div
          {...dropProps("none")}
          className={cn(
            "mb-3 overflow-hidden rounded-xl border border-dashed transition-colors",
            over === "none" ? "border-primary bg-primary/5" : "border-border",
          )}
        >
          <p className="px-4 pt-2.5 pb-1 font-medium text-muted-foreground text-xs uppercase tracking-wide">
            À classer · {unsorted.length}
          </p>
          <ul className="[&>li:first-child>div]:border-t-0">
            <AnimatePresence initial={false}>
              {unsorted.map((todo) => (
                <TodoRow key={todo.id} todo={todo} {...rowProps} compact draggable />
              ))}
            </AnimatePresence>
          </ul>
        </div>
      )}

      <div className="mb-1.5 hidden grid-cols-2 gap-3 px-1 font-medium text-muted-foreground text-xs uppercase tracking-wide sm:grid">
        <span>Urgent</span>
        <span>Pas urgent</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {LEVELS.map((level) => {
          const p = PRIORITIES[level];
          const items = open.filter((t) => t.priority === level);
          return (
            <section
              key={level}
              aria-label={`${p.action} : ${p.label}`}
              {...dropProps(level)}
              className={cn(
                "flex min-h-40 flex-col overflow-hidden rounded-xl border transition-[border-color,box-shadow] duration-150",
                p.tint,
                over === level ? "border-primary ring-[3px] ring-primary/15" : "border-border/60",
              )}
            >
              <header className="flex items-start justify-between gap-2 px-4 pt-3 pb-2">
                <div className="min-w-0">
                  <h3 className={cn("flex items-center gap-2 font-semibold text-[0.9375rem]", p.text)}>
                    <span className={cn("size-2 rounded-full", p.dot)} aria-hidden="true" />
                    {p.action}
                  </h3>
                  <p className="mt-0.5 text-muted-foreground text-xs">{p.label}</p>
                </div>
                <span className="mt-0.5 rounded-full bg-background/80 px-2 py-0.5 font-medium text-xs tabular-nums shadow-xs">
                  {items.length}
                </span>
              </header>
              <ul className="flex-1 [&>li:first-child>div]:border-t-0">
                <AnimatePresence initial={false}>
                  {items.map((todo) => (
                    <TodoRow key={todo.id} todo={todo} {...rowProps} compact draggable />
                  ))}
                </AnimatePresence>
              </ul>
              <QuickAdd level={level} onAdd={onAdd} disabled={disabled} />
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** Ajout direct dans une case : la priorité est celle de la case. */
function QuickAdd({ level, onAdd, disabled }) {
  const [title, setTitle] = useState("");
  const p = PRIORITIES[level];

  async function submit(e) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    setTitle("");
    const ok = await onAdd({ title: clean, ...EMPTY_META, priority: level });
    if (!ok) setTitle(clean);
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2 border-border/40 border-t px-4 py-1.5">
      <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value.slice(0, MAX_LENGTH))}
        onKeyDown={(e) => e.key === "Escape" && setTitle("")}
        disabled={disabled}
        placeholder="Ajouter…"
        aria-label={`Ajouter une tâche : ${p.action}`}
        maxLength={MAX_LENGTH}
        className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
      />
    </form>
  );
}
