/**
 * Page de destination passée en `?next=` : uniquement un chemin interne au site
 * (pas de redirection ouverte vers un autre domaine).
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (value.startsWith("/auth/")) return null;
  return value;
}

/** `?next=` de l'URL courante (navigateur). */
export function currentNext(): string | null {
  if (typeof window === "undefined") return null;
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}
