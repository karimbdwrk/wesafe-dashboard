"use client";

import { useLayoutEffect, useRef } from "react";

import { Input } from "@/components/ui/input";

/**
 * Champ numérique affiché par groupes (SIRET, NDA…) : `value` = chiffres
 * seuls, `format` les met en forme, `onChange` reçoit les chiffres (au plus
 * `maxDigits`). Le curseur reste après le même chiffre quand des espaces
 * s'ajoutent ou disparaissent (correction au milieu du numéro).
 */
export function DigitsInput({ value = "", onChange, format, maxDigits, ...props }) {
  const ref = useRef(null);
  // Nombre de chiffres avant le curseur, à rétablir après la mise en forme
  const caretDigits = useRef(null);

  const display = format(value);

  useLayoutEffect(() => {
    const el = ref.current;
    if (caretDigits.current == null || !el || document.activeElement !== el) return;
    let seen = 0;
    let pos = 0;
    while (pos < display.length && seen < caretDigits.current) {
      if (/\d/.test(display[pos])) seen++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
    caretDigits.current = null;
  }, [display]);

  function handleChange(e) {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    caretDigits.current = raw.slice(0, caret).replace(/\D/g, "").length;
    onChange(raw.replace(/\D/g, "").slice(0, maxDigits));
  }

  return (
    <Input
      ref={ref}
      inputMode="numeric"
      autoComplete="off"
      className="tabular-nums"
      {...props}
      value={display}
      onChange={handleChange}
    />
  );
}
