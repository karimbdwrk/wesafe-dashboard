// Polices embarquées dans le dépôt (files/, sous-ensemble latin, WOFF2 de Google Fonts via Fontsource,
// licence SIL OFL 1.1 dans files/licenses/) : le build ne télécharge plus rien chez Google Fonts,
// dont les échecs ponctuels faisaient échouer le déploiement Vercel. Seule Inter (police par défaut)
// est préchargée ; les autres, au choix dans les préférences d'affichage, se chargent à la demande.
import localFont from "next/font/local";

const inter = localFont({
  src: "./files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});

const jakarta = localFont({
  src: "./files/plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  display: "swap",
  preload: false,
  variable: "--font-jakarta",
});

const roboto = localFont({
  src: "./files/roboto-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--font-roboto",
});

const geist = localFont({
  src: "./files/geist-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--font-geist",
});

const poppins = localFont({
  src: [
    { path: "./files/poppins-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./files/poppins-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./files/poppins-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-poppins",
});

const outfit = localFont({
  src: "./files/outfit-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--font-outfit",
});

const geistMono = localFont({
  src: "./files/geist-mono-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--font-geist-mono",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

const dmSans = localFont({
  src: "./files/dm-sans-latin-wght-normal.woff2",
  weight: "100 1000",
  display: "swap",
  preload: false,
  variable: "--font-dm-sans",
});

const nunito = localFont({
  src: "./files/nunito-latin-wght-normal.woff2",
  weight: "200 1000",
  display: "swap",
  preload: false,
  variable: "--font-nunito",
});

const gabriela = localFont({
  src: "./files/gabriela-latin-400-normal.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  variable: "--font-gabriela",
});

const manrope = localFont({
  src: "./files/manrope-latin-wght-normal.woff2",
  weight: "200 800",
  display: "swap",
  preload: false,
  variable: "--font-manrope",
});

const greatVibes = localFont({
  src: "./files/great-vibes-latin-400-normal.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  variable: "--font-great-vibes",
});

export const fontRegistry = {
  inter: {
    label: "Inter",
    font: inter,
  },
  roboto: {
    label: "Roboto",
    font: roboto,
  },
  poppins: {
    label: "Poppins",
    font: poppins,
  },
  geist: {
    label: "Geist",
    font: geist,
  },
  geistMono: {
    label: "Geist Mono",
    font: geistMono,
  },
  jakarta: {
    label: "Plus Jakarta Sans",
    font: jakarta,
  },
  nunito: {
    label: "Nunito",
    font: nunito,
  },
  gabriela: {
    label: "Gabriela",
    font: gabriela,
  },
  outfit: {
    label: "Outfit",
    font: outfit,
  },
  manrope: {
    label: "Manrope",
    font: manrope,
  },
  dmSans: {
    label: "DM Sans",
    font: dmSans,
  },
  greatVibes: {
    label: "Great Vibes",
    font: greatVibes,
  },
} as const;

export type FontKey = keyof typeof fontRegistry;

export const fontVars = (Object.values(fontRegistry) as Array<(typeof fontRegistry)[FontKey]>)
  .map((f) => f.font.variable)
  .join(" ");

export const fontOptions = (Object.entries(fontRegistry) as Array<[FontKey, (typeof fontRegistry)[FontKey]]>).map(
  ([key, f]) => ({
    key,
    label: f.label,
    variable: f.font.variable,
  }),
);
