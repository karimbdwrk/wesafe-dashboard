/**
 * Liens des emails : https://wesafeapp.fr/go/<cible>[/<id>]
 *
 * Sur un téléphone où l'app est installée, le lien ouvre l'app (lien universel
 * déclaré dans /.well-known). Sinon cette page du site redirige vers la page
 * équivalente du tableau de bord, selon le rôle du compte connecté.
 * Miroir de wesafe-app/utils/goLinks.js : garder les deux alignés.
 *
 * Cibles : candidature/<id>, candidatures, offre/<id>, offres, publier,
 * documents, profil, abonnement, formations, formateur, notification/<id>,
 * accueil.
 */
import { homeForRole } from "@/lib/supabase/user-role";

const enc = encodeURIComponent;

/** Page du site pour une cible /go, selon le rôle (candidate | company | center | admin…). */
export function goLinkPath(segments, role) {
  const [target, id] = segments;
  const home = homeForRole(role);

  if (role === "candidate") {
    switch (target) {
      case "candidature":
        return id ? `/dashboard/candidat/candidatures/${enc(id)}` : "/dashboard/candidat/candidatures";
      case "candidatures":
        return "/dashboard/candidat/candidatures";
      case "offre":
        return id ? `/jobs/${enc(id)}` : "/jobs";
      case "offres":
        return "/jobs";
      case "documents":
        return "/dashboard/candidat/documents";
      case "profil":
        return "/dashboard/candidat/profil";
      case "formations":
        return "/dashboard/candidat/formations";
      case "formateur":
        return "/dashboard/candidat/formateur";
      default:
        return "/dashboard/candidat";
    }
  }

  if (role === "company") {
    switch (target) {
      case "candidature":
        return id ? `/dashboard/my-applications?id=${enc(id)}` : "/dashboard/my-applications";
      case "candidatures":
        return "/dashboard/my-applications";
      case "offre":
        return id ? `/dashboard/my-jobs?job=${enc(id)}` : "/dashboard/my-jobs";
      case "offres":
        return "/dashboard/my-jobs";
      case "publier":
        return "/dashboard/my-jobs?new=true";
      case "documents":
        return "/dashboard/company/documents";
      case "profil":
        return "/dashboard/company";
      case "abonnement":
        return "/dashboard/billing";
      default:
        return home;
    }
  }

  if (role === "center") {
    switch (target) {
      case "formations":
        return "/dashboard/centre/reservations";
      case "documents":
        return "/dashboard/centre/documents";
      case "profil":
        return "/dashboard/centre/profil";
      case "abonnement":
        return "/dashboard/abonnement-centre";
      default:
        return home;
    }
  }

  return home;
}

/** Page du site pour une notification (mêmes règles que l'app). */
export function notificationPath(n, role) {
  if (!n) return homeForRole(role);
  const meta = n.metadata ?? {};
  switch (n.entity_type) {
    case "application":
    case "message":
      return goLinkPath(["candidature", n.entity_id], role);
    case "job":
      return goLinkPath(["offre", n.entity_id], role);
    case "onboarding":
      // Relance d'un dossier d'inscription incomplet : page où compléter (profil ou documents)
      return goLinkPath([meta.go === "documents" ? "documents" : "profil"], role);
    // Décision de l'équipe sur un document du candidat (identité, sécurité sociale, documents pro)
    case "cnaps_card_review":
    case "diploma_review":
    case "certification_review":
    case "identity_review":
    case "social_security_review":
      return goLinkPath(["documents"], role);
    // Crédits Last Minute offerts par l'équipe (registre des crédits) : solde sur la page Facturation
    case "company":
      return meta.go === "credits" ? goLinkPath(["abonnement"], role) : goLinkPath(["accueil"], role);
    case "training_center_document":
      return "/dashboard/centre/documents";
    case "training_center":
      return "/dashboard/centre";
    case "trainer_document":
    case "trainer_category":
    case "trainer_invitation":
      return "/dashboard/candidat/formateur";
    case "training_booking":
    case "training_booking_message": {
      // Message : la conversation s'ouvre avec la réservation
      const chat = n.entity_type === "training_booking_message" ? "&chat=1" : "";
      const base = role === "center" ? "/dashboard/centre/reservations" : "/dashboard/candidat/formations";
      return n.entity_id ? `${base}?id=${enc(n.entity_id)}${chat}` : base;
    }
    case "training_recycling":
      // Une seule formation Premium concernée : sa fiche ; sinon le catalogue de la catégorie
      if (meta.training_id) return `/formations/${enc(meta.training_id)}`;
      return meta.category_code ? `/formations?categorie=${enc(meta.category_code)}` : "/formations";
    case "trainer_job_application":
      if (role === "center")
        return meta.offer_id ? `/dashboard/centre/recrutement/${enc(meta.offer_id)}` : "/dashboard/centre/recrutement";
      return meta.offer_id
        ? `/dashboard/candidat/formateur/offres/${enc(meta.offer_id)}`
        : "/dashboard/candidat/formateur";
    default:
      return goLinkPath(["accueil"], role);
  }
}
