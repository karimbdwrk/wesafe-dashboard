import Image from "next/image";

import { APPSTORE_URL, PLAYSTORE_URL } from "@/lib/app-links";

import appstoreImg from "../../media/appstore.png";
import playstoreImg from "../../media/playstore.png";

export { APPSTORE_URL, PLAYSTORE_URL };

/** Liens de téléchargement de l'app WeSafe Recruitment (App Store et Google Play). */
export function AppStoreBadges({ height = 44, className = "" }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <a href={APPSTORE_URL} target="_blank" rel="noopener noreferrer" className="transition-opacity hover:opacity-80">
        <Image src={appstoreImg} alt="Télécharger sur l'App Store" height={height} />
      </a>
      <a href={PLAYSTORE_URL} target="_blank" rel="noopener noreferrer" className="transition-opacity hover:opacity-80">
        <Image src={playstoreImg} alt="Disponible sur Google Play" height={height} />
      </a>
    </div>
  );
}
