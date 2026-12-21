import { Check } from "lucide-react";

import { PASSWORD_RULES } from "@/lib/password-rules";
import { cn } from "@/lib/utils";

/** Règles du mot de passe, cochées en direct pendant la saisie. */
export function PasswordChecklist({ password, id }) {
  return (
    <ul
      id={id}
      className="grid gap-x-4 gap-y-1 pt-1 text-[0.8125rem] sm:grid-cols-2"
      aria-label="Règles du mot de passe"
    >
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <li
            key={rule.key}
            className={cn(
              "flex items-center gap-1.5 transition-colors duration-150",
              ok ? "text-green-700 dark:text-green-400" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
                ok ? "border-transparent bg-green-600 text-white dark:bg-green-500" : "border-foreground/25",
              )}
              aria-hidden="true"
            >
              {ok && <Check className="size-2.5" strokeWidth={3.5} />}
            </span>
            {rule.label}
            <span className="sr-only">{ok ? " : respectée" : " : manquante"}</span>
          </li>
        );
      })}
    </ul>
  );
}
