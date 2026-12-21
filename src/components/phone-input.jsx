"use client";

import { useLayoutEffect, useRef } from "react";

import { Input } from "@/components/ui/input";
import { formatPhone } from "@/lib/phone";

/**
 * Champ téléphone qui groupe les chiffres par deux pendant la saisie.
 * Le curseur reste après le même chiffre, même quand une espace est ajoutée ou retirée.
 * `onChange(value)` reçoit directement le numéro formaté.
 */
export function PhoneInput({ value, onChange, ...props }) {
  const ref = useRef(null);
  const caret = useRef(null);

  // Après le rendu : replace le curseur derrière le n-ième chiffre tapé
  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    let seen = 0;
    let pos = 0;
    while (pos < el.value.length && seen < caret.current) {
      if (/[\d+]/.test(el.value[pos])) seen++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
    caret.current = null;
  });

  return (
    <Input
      ref={ref}
      type="tel"
      inputMode="tel"
      value={value}
      onChange={(e) => {
        let next = e.target.value;
        let at = e.target.selectionStart ?? next.length;
        // Retour arrière sur une espace : elle reviendrait aussitôt, on efface le chiffre d'avant
        const digits = (v) => v.replace(/\D/g, "");
        if (e.nativeEvent.inputType === "deleteContentBackward" && digits(next) === digits(value ?? "") && at > 0) {
          const before = next.slice(0, at).replace(/\d(\D*)$/, "$1");
          next = before + next.slice(at);
          at = before.length;
        }
        caret.current = next.slice(0, at).replace(/[^\d+]/g, "").length;
        onChange(formatPhone(next));
      }}
      className="tabular-nums"
      {...props}
    />
  );
}
