"use client";

import { useRef, useState } from "react";

import { MapPin } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { regions } from "@/constants/regions";

export const addressLabel = (a) =>
  a ? [a.street, [a.postcode, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";

/**
 * Adresse avec suggestions (api-adresse.data.gouv.fr), comme le champ de l'app :
 * renseigne aussi le département et les coordonnées (recherche par lieu).
 * Avec `onComplementChange`, ajoute le champ « Complément d'adresse » (bâtiment, étage…).
 * `onQueryChange` reçoit le texte saisi : distingue un champ vidé (adresse retirée)
 * d'une saisie sans suggestion choisie (`value` vaut null dans les deux cas).
 */
export function AddressField({ value, onChange, complement, onComplementChange, onQueryChange }) {
  const [query, setQuery] = useState(addressLabel(value));
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const timer = useRef(null);

  function search(text) {
    setQuery(text);
    onQueryChange?.(text);
    onChange(null); // tant qu'aucune suggestion n'est choisie
    clearTimeout(timer.current);
    if (text.trim().length < 4) return setSuggestions([]);
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(text)}&limit=5`);
        const json = await res.json();
        setSuggestions(
          (json.features ?? []).map((item) => {
            const ctx = (item.properties.context || "").split(", ");
            return {
              label: item.properties.label,
              street: item.properties.name,
              postcode: item.properties.postcode,
              city: item.properties.city,
              department_code: ctx[0] || null,
              // Noms du département et de la région (profils candidats, comme l'app)
              department: ctx[1] || null,
              region: ctx[2] || null,
              region_code: regions.find((r) => r.nom === ctx[2])?.code ?? null,
              latitude: item.geometry?.coordinates?.[1] ?? null,
              longitude: item.geometry?.coordinates?.[0] ?? null,
            };
          }),
        );
        setOpen(true);
      } catch {
        setSuggestions([]);
      }
    }, 300);
  }

  const field = (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor="address">Adresse</Label>
      <Input
        id="address"
        autoComplete="off"
        value={query}
        onChange={(e) => search(e.target.value)}
        onFocus={() => suggestions.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Numéro, rue, ville"
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-md">
          {suggestions.map((s) => (
            <li key={s.label}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s);
                  setQuery(s.label);
                  onQueryChange?.(s.label);
                  setOpen(false);
                }}
              >
                <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  if (!onComplementChange) return field;
  return (
    <>
      {field}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="address-complement">
          Complément d'adresse <span className="font-normal text-muted-foreground">(facultatif)</span>
        </Label>
        <Input
          id="address-complement"
          autoComplete="address-line2"
          maxLength={120}
          value={complement ?? ""}
          onChange={(e) => onComplementChange(e.target.value)}
          placeholder="Bâtiment, étage, porte…"
        />
      </div>
    </>
  );
}

/** Adresse au format du champ à partir des colonnes street/postcode/city… d'une ligne. */
export const addressFromRow = (row) =>
  row?.street || row?.city
    ? {
        street: row.street,
        postcode: row.postcode,
        city: row.city,
        department_code: row.department_code,
        latitude: row.latitude,
        longitude: row.longitude,
      }
    : null;

/** Colonnes d'adresse à enregistrer (toutes nulles si `address` est null). */
export const addressColumns = (address) => ({
  street: address?.street ?? null,
  postcode: address?.postcode ?? null,
  city: address?.city ?? null,
  department_code: address?.department_code ?? null,
  latitude: address?.latitude ?? null,
  longitude: address?.longitude ?? null,
});
