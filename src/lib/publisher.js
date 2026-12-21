/**
 * Éditeur du site et de l'app (mêmes informations que les mentions légales) :
 * source unique pour le JSON-LD Organization, /contact et /a-propos.
 * Les mentions légales (texte juridique) les reprennent à la main : garder aligné.
 */
export const PUBLISHER = {
  brand: "WeSafe",
  legalName: "AIZEN SECURITY",
  activity: "entreprise de sécurité privée",
  street: "94 Avenue Paul Vaillant Couturier",
  postalCode: "94400",
  city: "Vitry-sur-Seine",
  country: "FR",
  siret: "98456608300015",
  vatId: "FR52984566083",
  phone: "+33756944060",
  phoneDisplay: "+33 7 56 94 40 60",
  email: "contact@wesafeapp.fr",
};

/** « 94 Avenue Paul Vaillant Couturier, 94400 Vitry-sur-Seine » */
export const PUBLISHER_ADDRESS = `${PUBLISHER.street}, ${PUBLISHER.postalCode} ${PUBLISHER.city}`;

/** Lien vers l'adresse dans une application de cartes. */
export const PUBLISHER_MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(PUBLISHER_ADDRESS)}`;
