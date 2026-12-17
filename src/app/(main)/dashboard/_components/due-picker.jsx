"use client";

import { useEffect, useId, useRef, useState } from "react";

import { CalendarDays, ChevronLeft, ChevronRight, Moon, Sun, Sunrise, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Popover as PopoverPrimitive } from "radix-ui";

import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/*
 * Échéance d'une tâche, façon Rappels : une pastille qui ouvre, depuis elle-même,
 * un panneau avec raccourcis, calendrier du mois et roues des heures et minutes.
 * Chaque choix s'applique tout de suite (le panneau reste ouvert pour enchaîner
 * date puis heure) ; les roues ne valident qu'une fois le défilement posé.
 * Valeurs : `date` "AAAA-MM-JJ" et `time` "HH:MM" (heure locale), ou null.
 */

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };
const ROW = 34; // hauteur d'une ligne des roues (px)
const VISIBLE = 5; // lignes visibles : la sélection est au centre
const MINUTE_STEP = 5;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 / MINUTE_STEP }, (_, i) => i * MINUTE_STEP);
const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];
const WEEKDAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const QUICK_TIMES = ["09:00", "12:00", "14:00", "18:00"];

const pad = (n) => String(n).padStart(2, "0");
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const mondayIndex = (d) => (d.getDay() + 6) % 7;

/** « Aujourd'hui », « Demain », « lundi », « 22 déc. » (+ année si différente). */
export function formatDay(iso, now = new Date()) {
  const date = fromISO(iso);
  const diff = Math.round((date - startOfDay(now)) / 864e5);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  if (diff === -1) return "Hier";
  if (diff > 1 && diff < 7) return date.toLocaleDateString("fr-FR", { weekday: "long" });
  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}

/** Raccourcis : aujourd'hui, demain, le week-end (samedi qui vient), lundi prochain. */
function shortcuts(now) {
  const today = startOfDay(now);
  const toSaturday = (5 - mondayIndex(today) + 7) % 7 || 7;
  const toMonday = 7 - mondayIndex(today);
  return [
    { key: "today", label: "Aujourd'hui", icon: Sun, date: today },
    { key: "tomorrow", label: "Demain", icon: Sunrise, date: addDays(today, 1) },
    { key: "weekend", label: "Week-end", icon: Moon, date: addDays(today, toSaturday) },
    { key: "nextweek", label: "Lundi", icon: CalendarDays, date: addDays(today, toMonday) },
  ];
}

/** Heure proposée quand on active l'heure : 9 h, ou l'heure pleine suivante si la date est aujourd'hui. */
function defaultTime(date, now) {
  if (date !== toISO(now)) return "09:00";
  return `${pad(Math.min(now.getHours() + 1, 23))}:00`;
}

// ─── Pastille + panneau ──────────────────────────────────────────────────────

export function DuePicker({ date, time, now: nowProp, onChange }) {
  const [open, setOpen] = useState(false);
  const now = nowProp ?? new Date();
  const label = date ? `${formatDay(date, now)}${time ? ` · ${time}` : ""}` : "Date";

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <span
        className={cn(
          "relative inline-flex items-center rounded-full",
          date ? "bg-primary/10 text-primary" : "text-muted-foreground",
        )}
      >
        <PopoverPrimitive.Trigger asChild>
          <button
            type="button"
            aria-label={date ? `Échéance : ${label}. Modifier` : "Ajouter une échéance"}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[0.8125rem] tabular-nums outline-none transition-[background-color,border-color,transform] duration-100 [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.96]",
              date
                ? "border-transparent pr-1.5"
                : "border-border/70 hover:bg-muted/60 hover:text-foreground data-[state=open]:bg-muted/60",
            )}
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        </PopoverPrimitive.Trigger>
        {date && (
          <button
            type="button"
            onClick={() => onChange({ due_date: null, due_time: null })}
            aria-label="Retirer l'échéance"
            className="-ml-1 mr-1 flex size-5 items-center justify-center rounded-full outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-90"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        )}
      </span>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            "z-50 w-[18.5rem] origin-(--radix-popover-content-transform-origin) rounded-2xl border border-border/60 p-3 text-popover-foreground outline-none",
            // Matériau : verre dépoli au-dessus du contenu, opaque si l'utilisateur réduit la transparence
            "bg-popover/92 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.25),0_2px_6px_-2px_rgb(0_0_0/0.08)] backdrop-blur-xl backdrop-saturate-150",
            "[@media(prefers-reduced-transparency:reduce)]:bg-popover [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none",
            // Naît de la pastille (origine = déclencheur), repart par le même chemin
            "data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:duration-150 data-[state=open]:duration-200 motion-reduce:data-[state=open]:zoom-in-100 motion-reduce:data-[state=closed]:zoom-out-100",
          )}
        >
          <MotionConfig reducedMotion="user" transition={SPRING}>
            <DuePanel date={date} time={time} now={now} onChange={onChange} onDone={() => setOpen(false)} />
          </MotionConfig>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function DuePanel({ date, time, now, onChange, onDone }) {
  const todayISO = toISO(now);
  const pickDate = (iso) => onChange({ due_date: iso, ...(time ? {} : { due_time: null }) });

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-1">
        {shortcuts(now).map((s) => {
          const iso = toISO(s.date);
          const active = iso === date;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => pickDate(iso)}
              aria-pressed={active}
              title={s.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[0.6875rem] leading-tight outline-none transition-[background-color,transform] duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-95",
                active ? "bg-primary/10 text-primary" : "text-foreground/80 hover:bg-foreground/[0.05]",
              )}
            >
              <s.icon className="size-4" aria-hidden="true" />
              <span className="font-medium">{s.label}</span>
              <span className={cn("text-[0.625rem]", active ? "text-primary/80" : "text-muted-foreground")}>
                {s.date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })}
              </span>
            </button>
          );
        })}
      </div>

      <MonthCalendar value={date} todayISO={todayISO} onSelect={pickDate} />

      <div className="-mx-3 border-border/60 border-t" />

      <TimeSection
        date={date}
        time={time}
        now={now}
        onChange={(t) => onChange(date ? { due_time: t } : { due_date: todayISO, due_time: t })}
      />

      <div className="flex items-center justify-between pt-0.5">
        {date ? (
          <button
            type="button"
            onClick={() => {
              onChange({ due_date: null, due_time: null });
              onDone();
            }}
            className="rounded-md px-1.5 py-1 text-red-600 text-sm outline-none hover:bg-red-500/10 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-60 dark:text-red-400"
          >
            Retirer
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onDone}
          className="h-8 rounded-full bg-primary px-4 font-medium text-primary-foreground text-sm outline-none transition-transform duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-95"
        >
          OK
        </button>
      </div>
    </div>
  );
}

// ─── Calendrier ──────────────────────────────────────────────────────────────

/**
 * Mois en 6 semaines fixes (la hauteur ne saute pas d'un mois à l'autre).
 * Changement de mois : le nouveau mois glisse depuis le côté de la flèche appuyée.
 * Clavier : flèches = jour, Page ↑/↓ = mois, Origine/Fin = début/fin de semaine.
 */
function MonthCalendar({ value, todayISO, onSelect }) {
  const initial = fromISO(value ?? todayISO);
  const [view, setView] = useState({ year: initial.getFullYear(), month: initial.getMonth(), dir: 0 });
  const [focusISO, setFocusISO] = useState(value ?? todayISO);
  const gridRef = useRef(null);
  const keyboard = useRef(false);
  const labelId = useId();

  // Valeur changée par un raccourci : le calendrier suit
  useEffect(() => {
    if (!value) return;
    const d = fromISO(value);
    setFocusISO(value);
    setView((v) =>
      v.year === d.getFullYear() && v.month === d.getMonth()
        ? v
        : { year: d.getFullYear(), month: d.getMonth(), dir: d > new Date(v.year, v.month, 1) ? 1 : -1 },
    );
  }, [value]);

  // Focus clavier : suit le jour actif, y compris après un changement de mois
  useEffect(() => {
    if (!keyboard.current) return;
    gridRef.current?.querySelector(`[data-iso="${focusISO}"]`)?.focus();
  });

  const shiftMonth = (delta) =>
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth(), dir: delta };
    });

  const moveFocus = (date) => {
    keyboard.current = true;
    const iso = toISO(date);
    setFocusISO(iso);
    if (date.getMonth() !== view.month || date.getFullYear() !== view.year) {
      setView({
        year: date.getFullYear(),
        month: date.getMonth(),
        dir: date > new Date(view.year, view.month, 1) ? 1 : -1,
      });
    }
  };

  const onKeyDown = (e) => {
    const current = fromISO(focusISO);
    const moves = {
      ArrowLeft: () => addDays(current, -1),
      ArrowRight: () => addDays(current, 1),
      ArrowUp: () => addDays(current, -7),
      ArrowDown: () => addDays(current, 7),
      Home: () => addDays(current, -mondayIndex(current)),
      End: () => addDays(current, 6 - mondayIndex(current)),
      PageUp: () => new Date(current.getFullYear(), current.getMonth() - 1, current.getDate()),
      PageDown: () => new Date(current.getFullYear(), current.getMonth() + 1, current.getDate()),
    };
    if (moves[e.key]) {
      e.preventDefault();
      moveFocus(moves[e.key]());
    }
  };

  const first = new Date(view.year, view.month, 1);
  const start = addDays(first, -mondayIndex(first));
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const title = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <div>
      <div className="mb-1 flex items-center justify-between pl-1.5">
        <h3 id={labelId} className="font-semibold text-sm capitalize tracking-[-0.01em]" aria-live="polite">
          {title}
        </h3>
        <div className="flex">
          <NavButton label="Mois précédent" onClick={() => shiftMonth(-1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </NavButton>
          <NavButton label="Mois suivant" onClick={() => shiftMonth(1)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </NavButton>
        </div>
      </div>

      <div className="grid grid-cols-7 pb-1" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={WEEKDAY_NAMES[i]} className="text-center font-medium text-[0.6875rem] text-muted-foreground">
            {d}
          </span>
        ))}
      </div>

      <div className="relative overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout" custom={view.dir}>
          <motion.div
            key={`${view.year}-${view.month}`}
            ref={gridRef}
            custom={view.dir}
            variants={{
              enter: (dir) => ({ x: dir * 48, opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (dir) => ({ x: dir * -48, opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            role="group"
            aria-labelledby={labelId}
            onKeyDown={onKeyDown}
            onPointerDown={() => {
              keyboard.current = false;
            }}
            className="grid grid-cols-7 gap-y-0.5"
          >
            {days.map((day) => {
              const iso = toISO(day);
              const outside = day.getMonth() !== view.month;
              const selected = iso === value;
              const today = iso === todayISO;
              const past = iso < todayISO;
              return (
                <div key={iso} className="flex justify-center">
                  <button
                    type="button"
                    data-iso={iso}
                    tabIndex={iso === focusISO ? 0 : -1}
                    onClick={() => {
                      setFocusISO(iso);
                      onSelect(iso);
                    }}
                    aria-label={day.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                    aria-current={today ? "date" : undefined}
                    aria-pressed={selected}
                    className={cn(
                      "flex size-9 items-center justify-center rounded-full text-[0.8125rem] tabular-nums outline-none transition-[background-color,color,transform] duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-90",
                      selected
                        ? "bg-primary font-semibold text-primary-foreground"
                        : today
                          ? "font-semibold text-primary hover:bg-primary/10"
                          : outside
                            ? "text-muted-foreground/45 hover:bg-foreground/[0.05]"
                            : past
                              ? "text-muted-foreground hover:bg-foreground/[0.05]"
                              : "hover:bg-foreground/[0.06]",
                    )}
                  >
                    {day.getDate()}
                  </button>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function NavButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-8 items-center justify-center rounded-full text-primary outline-none transition-[background-color,transform] duration-100 hover:bg-primary/10 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-90"
    >
      {children}
    </button>
  );
}

// ─── Heure ───────────────────────────────────────────────────────────────────

/** Interrupteur « Heure », puis roues heures / minutes et heures rapides. */
function TimeSection({ date, time, now, onChange }) {
  const switchId = useId();
  const [h, m] = time ? time.split(":").map(Number) : [9, 0];
  const minute = Math.min(55, Math.round(m / MINUTE_STEP) * MINUTE_STEP);
  const set = (hour, min) => onChange(`${pad(hour)}:${pad(min)}`);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 px-1.5">
        <label htmlFor={switchId} className="flex items-center gap-2 font-medium text-sm">
          Heure
          {time && <span className="font-normal text-muted-foreground tabular-nums">{time}</span>}
        </label>
        <Switch
          id={switchId}
          checked={Boolean(time)}
          onCheckedChange={(on) => onChange(on ? defaultTime(date, now) : null)}
        />
      </div>

      <AnimatePresence initial={false}>
        {time && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2.5 pt-0.5">
              <div className="relative flex items-stretch justify-center gap-1 rounded-xl">
                {/* Bande de sélection derrière la ligne centrale */}
                <div
                  className="pointer-events-none absolute inset-x-2 rounded-lg bg-foreground/[0.06]"
                  style={{ top: ROW * Math.floor(VISIBLE / 2), height: ROW }}
                  aria-hidden="true"
                />
                <Wheel label="Heures" values={HOURS} value={h} onChange={(v) => set(v, minute)} />
                <span
                  className="relative flex items-center font-semibold text-lg text-muted-foreground"
                  aria-hidden="true"
                >
                  :
                </span>
                <Wheel label="Minutes" values={MINUTES} value={minute} onChange={(v) => set(h, v)} />
              </div>
              <div className="grid grid-cols-4 gap-1">
                {QUICK_TIMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChange(t)}
                    aria-pressed={t === time}
                    className={cn(
                      "h-7 rounded-full text-xs tabular-nums outline-none transition-[background-color,transform] duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-95",
                      t === time
                        ? "bg-primary/10 font-medium text-primary"
                        : "bg-foreground/[0.04] hover:bg-foreground/[0.08]",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Roue façon iOS : défilement natif (inertie du navigateur) aimanté sur chaque ligne,
 * valeur validée quand le défilement se pose. Un appui sur une valeur y glisse ;
 * au clavier, flèches haut / bas.
 */
function Wheel({ label, values, value, onChange }) {
  const ref = useRef(null);
  const settle = useRef(null);
  const fromScroll = useRef(false);
  const index = Math.max(0, values.indexOf(value));
  const [live, setLive] = useState(index);
  const pad = ROW * Math.floor(VISIBLE / 2);

  // Valeur venue d'ailleurs (heure rapide, interrupteur) : la roue s'y place
  useEffect(() => {
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    const el = ref.current;
    if (!el) return;
    setLive(index);
    const top = index * ROW;
    if (Math.abs(el.scrollTop - top) > 1) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ top, behavior: el.dataset.ready && !reduce ? "smooth" : "auto" });
    }
    el.dataset.ready = "1";
  }, [index]);

  useEffect(() => () => clearTimeout(settle.current), []);

  const onScroll = () => {
    const el = ref.current;
    const i = Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
    setLive(i);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      if (values[i] !== value) {
        fromScroll.current = true;
        onChange(values[i]);
      }
    }, 140);
  };

  const scrollToIndex = (i) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollTo({ top: i * ROW, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div
      ref={ref}
      role="listbox"
      tabIndex={0}
      aria-label={label}
      aria-activedescendant={`${label}-${values[live]}`}
      onScroll={onScroll}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          scrollToIndex(Math.min(values.length - 1, Math.max(0, live + (e.key === "ArrowDown" ? 1 : -1))));
        }
      }}
      className="relative w-16 snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-lg outline-none [-ms-overflow-style:none] [scrollbar-width:none] focus-visible:ring-[3px] focus-visible:ring-ring/40 [&::-webkit-scrollbar]:hidden"
      style={{
        height: ROW * VISIBLE,
        paddingTop: pad,
        paddingBottom: pad,
        // Les valeurs s'estompent vers les bords, comme une roue qui tourne
        maskImage: "linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent)",
      }}
    >
      {values.map((v, i) => (
        <div
          key={v}
          id={`${label}-${v}`}
          role="option"
          aria-selected={i === live}
          tabIndex={-1}
          onClick={() => scrollToIndex(i)}
          onKeyDown={undefined}
          className={cn(
            "flex snap-center items-center justify-center text-lg tabular-nums transition-[color,opacity] duration-100",
            i === live ? "font-semibold text-foreground" : "text-muted-foreground",
          )}
          style={{ height: ROW }}
        >
          {String(v).padStart(2, "0")}
        </div>
      ))}
    </div>
  );
}
