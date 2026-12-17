import Image, { type StaticImageData } from "next/image";

import { cn } from "@/lib/utils";

type ThemedShotProps = {
  light: StaticImageData;
  /** Version sombre, affichée avec le thème sombre (classe .dark). */
  dark?: StaticImageData;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
};

/**
 * Capture d'écran de l'app ou du site (media/landing), en version claire et
 * sombre selon le thème. Import statique : Next.js optimise l'image, connaît
 * ses dimensions et affiche un aperçu flou pendant le chargement.
 */
export function ThemedShot({ light, dark, alt, sizes, className, priority }: ThemedShotProps) {
  const base = cn("block h-full w-full object-cover object-top", className);
  return (
    <>
      <Image
        src={light}
        alt={alt}
        sizes={sizes}
        placeholder="blur"
        priority={priority}
        className={cn(base, dark && "dark:hidden")}
      />
      {dark && (
        <Image
          src={dark}
          alt={alt}
          sizes={sizes}
          placeholder="blur"
          // Pas de préchargement (une seule version s'affiche), mais pas de chargement différé non plus
          loading={priority ? "eager" : undefined}
          className={cn(base, "hidden dark:block")}
        />
      )}
    </>
  );
}
