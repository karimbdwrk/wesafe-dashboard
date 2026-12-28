// Apparence du champ de paiement Stripe calquée sur les champs du site (couleurs du thème,
// clair ou sombre, police Inter, coins et focus identiques à <Input>).
export const STRIPE_FONTS = [
  { cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" },
];

/** `fontSizeBase` : 16px dans l'app mobile, sinon iOS zoome à la saisie dans le champ. */
export function stripeAppearance({ fontSizeBase = "14px" } = {}) {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const token = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const dark = root.classList.contains("dark");
  const primary = token("--primary", "#6d5ef8");
  const border = token("--input", "#e5e7eb");
  const card = token("--card", dark ? "#18181b" : "#ffffff");
  const text = token("--foreground", dark ? "#fafafa" : "#0f172a");
  const muted = token("--muted-foreground", "#94a3b8");
  const danger = token("--destructive", "#ef4444");

  return {
    theme: dark ? "night" : "stripe",
    labels: "above",
    variables: {
      colorPrimary: primary,
      colorBackground: card,
      colorText: text,
      colorTextSecondary: muted,
      colorTextPlaceholder: muted,
      colorDanger: danger,
      fontFamily: "Inter, system-ui, sans-serif",
      fontSizeBase,
      fontWeightNormal: "400",
      fontWeightMedium: "500",
      borderRadius: "10px",
      spacingUnit: "4px",
      gridRowSpacing: "14px",
    },
    rules: {
      ".Label": { fontWeight: "500", fontSize: "13px", color: text, marginBottom: "6px" },
      ".Input": {
        border: `1px solid ${border}`,
        boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
        padding: "9px 12px",
        backgroundColor: dark ? "rgba(255, 255, 255, 0.03)" : card,
      },
      ".Input:focus": { borderColor: primary, boxShadow: `0 0 0 3px ${primary}33`, outline: "none" },
      ".Input--invalid": { borderColor: danger, boxShadow: "none" },
      ".AccordionItem": { border: `1px solid ${border}`, boxShadow: "none", padding: "14px 16px" },
      ".AccordionItem--selected": { borderColor: primary },
      ".Error": { fontSize: "12.5px" },
    },
  };
}
