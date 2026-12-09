import Image from "next/image";

import appstoreImg from "../../media/appstore.png";
import playstoreImg from "../../media/playstore.png";

export const APPSTORE_URL = "https://apps.apple.com/fr/app/wesafe-recruitment/id6737527469";
export const PLAYSTORE_URL = "https://play.google.com/store/apps/details?id=com.aizensecu.wesafe";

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
