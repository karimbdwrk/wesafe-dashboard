# CLAUDE.md — WeSafe Dashboard (site + back-office web)

Site public **et** dashboard navigateur de WeSafe Recruitment (recrutement dans la sécurité privée). Il partage le **même projet Supabase** que l'app mobile (`../wesafe-app`, voir son `CLAUDE.md`, source de vérité pour le métier, les rôles et les statuts).

Rôle du site :

- vitrine publique (landing, offres, tarifs, blog, pages légales, pages partagées depuis l'app : offre, profil, contrat) ;
- **seul endroit où l'on paie** (Stripe) : abonnements entreprises et centres, crédits Last Minute — l'app ouvre le site pour acheter ;
- back-office admin (validation des entreprises / documents, offres, messagerie support, finance, blog, newsletter) ;
- espace entreprise web (offres, candidatures, contrats, facturation).

Langue de l'UI, des commentaires et des commits : **français**. Déployé sur Vercel.

## Stack

- **Next.js 16** (App Router, Turbopack, React Compiler) / React 19 — base : template « studio-admin » (shadcn admin dashboard), d'où des restes (`auth/v1`, `auth/v2`, `leads`, `coming-soon`, `data/users.ts`)
- **Supabase** via `@supabase/supabase-js` (pas `@supabase/ssr`) : client navigateur `src/lib/supabase/supabaseClient.ts` (clé anon, session en localStorage), client serveur `supabaseAdmin.ts` (service role, **uniquement** dans `src/server/` et `src/app/api/`)
- UI : shadcn/ui (`src/components/ui/`, base-ui + Radix), Tailwind 4, `lucide-react`, `sonner`, framer-motion (landing), TanStack Table / Query, Recharts
- Stripe : `src/lib/stripe/stripe.ts`, routes `src/app/api/stripe/*`, URL de retour via `getAppUrl()` (`NEXT_PUBLIC_APP_URL` sinon l'hôte de la requête)
- Lint/format : **Biome** (2 espaces, guillemets doubles, virgules finales, largeur 120) + husky/lint-staged
- Pages majoritairement en **JavaScript (`.jsx`)**, composants du template en TS

## Commandes

```bash
npm run dev        # next dev -p 3030
npm run build
npm run check      # biome check (check:fix pour corriger)
```

Variables (`.env`, modèle dans `.env.example`) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` (Standard+/Premium et `CENTER_PLUS`/`CENTER_PREMIUM` mensuel/annuel, pack Last Minute). Ne jamais committer `.env`.

## Arborescence

```
src/app/page.jsx                 Landing (refonte « apple-design » en cours)
src/app/(external)/              Pages publiques : jobs, jobs/[id], profile/[id], contracts/[uuid],
                                 tarifs, blog, contact, a-propos, légal, reset-password, supprimer-mon-compte
src/app/(main)/auth/login|register   Connexion / inscription (v1, v2 = restes du template)
src/app/(main)/dashboard/        Dashboard, 1 dossier = 1 page (+ _components/ locaux)
src/app/api/stripe/              Checkout abonnement, crédits, Last Minute, sponsoring, portail, webhook
src/app/api/jobs/use-credit/     Consommation d'un crédit Last Minute
src/navigation/sidebar/          Menus par rôle (companySidebarItems, candidateSidebarItems, sidebarItems = admin)
src/components/guards/           CompanyGuard, CandidateGuard, SuperAdminGuard (côté client)
src/server/server-actions.ts     Server actions (service role) : notifs support, checkIsSuperAdmin, préférences
src/constants/                   Copie des référentiels de l'app (catégories, diplômes, CNAPS…)
src/middleware.ts                Aiguillage par cookie user_role : un centre est limité à /dashboard/centre* et /dashboard/abonnement-centre, les autres rôles en sont exclus, routes entreprise réservées à company
```

Alias : `@/` → `src/`.

## Auth & rôles

- Connexion email/mot de passe avec `supabase.auth` (`login-form.tsx`, accepte `?next=`). Rôle déterminé dans cet ordre : `profiles` → `candidate` ; `admins.role = super_admin` ; `companies` → `company` ; `training_centers` → `center` ; `admins.role = admin`. Sinon déconnexion (« aucun rôle »). Même logique factorisée dans `src/lib/supabase/user-role.ts` (`detectUserRole`). Le rôle est posé dans le cookie **`user_role`** (lu par `middleware.ts`) ; la sidebar (`app-sidebar.tsx`) le recalcule depuis les tables.
- Les comptes avec `profile_status` / `company_status = deleted` sont refusés.
- **Admins du site = table `admins` (`id`, `role` `admin|super_admin`, `permissions` jsonb)**. `is_wesafe_admin()` (RPC/RLS de la formation) lit `admins` et `wesafe_admins` (migration `20261211090000_training_admins_from_dashboard.sql` de l'app). super_admin = tout ; admin = **droits par rubrique** cochés par un super admin (voir « Droits des admins » ci-dessous).
- **Tout `/dashboard` exige une session** : `AuthGate` (`src/components/guards/auth-gate.tsx`, dans le layout du dashboard) vérifie la session Supabase avant tout affichage ; sans session (ou à la déconnexion, y compris depuis un autre onglet) → page d'accueil `/` et cookie `user_role` effacé. Le middleware ne peut pas le faire : la session est en localStorage. Les guards renvoient aussi vers `/`.
- Les guards (`CompanyGuard`, `CenterGuard`, `AdminGuard`, `SuperAdminGuard`) sont côté client : la vraie protection, ce sont les **RLS** Supabase et les routes API.
- **Modération des comptes (super admin)** : panneau « Accès au compte » (`dashboard/_components/account-moderation.jsx`) dans les fiches candidat, entreprise (`users`) et centre (`formation/centres`), via `/api/admin/accounts` (GET état, POST `block` / `unblock` / `delete` / `restore`, `forbidUnlessSuperAdmin`). Bloquer = statut `suspended` + bannissement Supabase Auth (connexion refusée dans l'app et sur le site, `user_banned` au login) ; supprimer = comme la suppression depuis l'app (statut `deleted`, `deletion_date` à 30 jours) + bannissement, restaurable. Le statut d'avant (et le motif d'un centre refusé) est gardé dans `app_metadata.wesafe_moderation`. Les comptes `admins` ne se modèrent pas. Les offres d'une entreprise `suspended` / `deleted` sont masquées en base (RLS restrictive, migration `20270103090000` de l'app) : rien à filtrer côté site.
- **Pages publiques des recruteurs** : `/entreprises/[id]` (présentation + offres publiées, liée depuis le nom de l'entreprise dans `JobDetail`, entreprises `suspended` / `deleted` / `rejected` en 404) et `/centres/[id]` (centres vérifiés, formations ouvertes) ; les deux dans le sitemap. Pendants des écrans `companyprofile` / `centerprofile` de l'app.
- **Publicités (super admin)** : page `/dashboard/publicites` via `/api/admin/ads` (GET liste + totaux, POST `save` / `toggle` / `delete` / `lookup`) et `/api/admin/ads/image` (envoi du visuel, bucket public `home-ads`), `forbidUnlessSuperAdmin`. Encarts 4:3 du carrousel de l'accueil candidat de l'app : annonceur, lien web ou page de l'app (`APP_TARGETS` de `src/lib/home-ads.js`), période, ciblage par départements / rayon autour d'une ville / métiers. Paiement réglé hors site. Table `home_ads` et RPC `candidate_home_ads()` / `track_home_ad()` : migration `20270111090000_home_ads` de l'app.
- **Démo (super admin)** : page `/dashboard/demo` via `/api/admin/demo` (GET `demo_status`, POST `enable` / `disable` / `reset` / `password`, `forbidUnlessSuperAdmin`) — bac à sable étanche en base (migrations `20270104090000_demo_sandbox` et `20270105090000` de l'app : RLS restrictives, données de démo visibles uniquement par un compte démo connecté — ni visiteurs, ni vrais comptes, ni admins, y compris notifications, support et file de validation (migration `20270106090000`) ; les routes admin en service role filtrent aussi (`isDemoId`, ex. `/api/admin/contracts`) — comptes bannis quand désactivée, réinitialisation chaque nuit). Ids de démo `de300000-…` (`src/lib/demo.ts`). Site : paiements refusés (`refuseDemoPayment` dans les routes Stripe), bandeau `DemoBanner` dans le dashboard, message « Démo indisponible » au login. 3 comptes partagés (candidat, entreprise, centre), mot de passe commun défini depuis la page (seul le hash est gardé).
- **Administrateurs (super admin)** : page `/dashboard/administrateurs` via `/api/admin/admins` (GET liste, POST `create` / `role` / `permissions` / `revoke`, `forbidUnlessSuperAdmin`). Création = compte Auth à e-mail confirmé + mot de passe provisoire fixé par le super admin (12 car. min., affiché une seule fois) + ligne `admins` ; l'adresse doit être libre (sinon l'ordre de détection du rôle au login donnerait un autre rôle). Retrait = ligne `admins` supprimée + bannissement (pas de suppression du compte : l'adresse reste prise). Jamais sur son propre compte, toujours au moins un super admin.
- **Droits des admins** : `admins.permissions` = `{ rubrique: [actions] }`, actions `read` (Voir) / `validate` (Valider : statuts de vérification) / `update` (Modifier) / `delete` (Supprimer, dont bloquer / supprimer un compte). Rubriques et actions possibles dans `src/lib/admin-permissions.js` (`MODULES`, avec les pages concernées), miroir de la migration `20270113090000_admin_permissions` de l'app. Appliqués : en base (trigger `a0_admin_permissions` sur les tables écrites par l'admin, policies restrictives sur les lectures sensibles, `admin_can()` / `admin_allows()`, table `admins` non modifiable côté client) ; dans les routes (`forbidUnlessAdminCan(req, rubrique, action)`) ; à l'affichage (`useAdminAccess()` de `src/lib/admin-access.js`, `can()`, menu filtré, `AdminGuard` par adresse, boutons masqués, `ReviewContent` en lecture seule sans « Valider »). Démo et Administrateurs restent réservés au super admin. Avant la migration, le site retombe sur l'ancien fonctionnement (admin = formation).
- **Routes API : toujours vérifier l'appelant.** Le client envoie son JWT avec `postWithAuth(url, body)` (`src/lib/supabase/auth-fetch.ts`) ; la route appelle `forbidUnlessOwner(req, companyId)` / `getRequestUser(req)` (`src/lib/supabase/request-auth.ts`) avant tout appel `supabaseAdmin`. Ne jamais faire confiance à un `companyId` du body.

## Pont app ↔ site

- L'app ouvre `https://wesafeapp.fr<page>#access_token=…&token_type=bearer&from=app&return=<écran>` (`wesafe-app/utils/openWebsite.js`). Les anciennes versions envoient `access_token` + `refresh_token` sans `from` : toujours supportées.
- `src/scripts/app-handoff-boot.tsx` (dans `<head>`) redirige ces liens vers **`/auth/app?next=<page>`**, qui envoie le jeton à **`/api/auth/app-handoff`** : la route vérifie le JWT et émet un lien magique à usage unique (aucun email), échangé par `verifyOtp` contre une **session propre au site**. Ne jamais reprendre le refresh token de l'app (le site le ferait tourner et déconnecterait l'app). Échec → page « Se connecter ».
- `/abonnements` (`?account=center`) redirige selon le rôle : entreprise → `/dashboard/billing`, centre → `/dashboard/abonnement-centre`, sinon `/tarifs`.
- Retour vers l'app : `/auth/app` mémorise l'écran (`src/lib/app-return.ts`, sessionStorage, survit à Stripe) ; `ReturnToAppBanner` (layout du dashboard) affiche « Retourner dans l'app » → `wesafe-app://<écran>`. L'app se resynchronise seule (Realtime / AppState).
- Stripe renvoie sur `/dashboard/billing?success=true` (ou `credits_success`, `lastminute_success`…).
- Le webhook (`api/stripe/webhook`) met à jour `companies.subscription_status`, `companies.last_minute_credits`, `jobs` (Last Minute/sponsoring) et insère dans `transactions`. Les métadonnées Stripe portent `companyId` / `planKey` / `jobId`.
- **Abonnements centres** (`src/lib/stripe/center-billing.ts`, routes `api/stripe/center-checkout` et `center-portal`) : métadonnées `account_type: "center"` + `center_id` ; le webhook traite ces événements avant ceux des entreprises. L'offre se déduit du **prix** de l'abonnement (pas des métadonnées, figées lors d'un changement via le portail) → `training_centers.subscription_status`. Client/abonnement Stripe dans `training_center_billing` et paiements dans `training_center_transactions` (migration `20261212090000_training_center_billing.sql` de l'app, écriture service role uniquement) — `transactions` reste réservée aux entreprises (`company_id` obligatoire). Un seul abonnement par centre : le changement d'offre passe par une **configuration de portail dédiée** (créée par le code, retrouvée par `metadata.wesafe_account = "center"`), limitée aux 4 prix centres.
- Domaine de production : `https://wesafeapp.fr` (`WEBSITE_URL` dans `wesafe-app/app.json`).
- **Formules entreprises** (`companies.subscription_status`) : règles dans `src/lib/company-plans.js` (miroir `wesafe-app/utils/companyPlan.js`), textes dans `src/lib/pricing-data.ts` (`COMPANY_PLAN_FEATURES` : chaque formule ne liste que ce qu'elle ajoute, mêmes libellés dans `wesafe-app/app/subscription.jsx`, `/dashboard/billing`, CGV art. 2.1, CGU 5.2). Standard : 3 offres / 30 j. Standard+ : 10 offres, annonces prioritaires, messagerie candidats, répertoire (« Mes contacts »), badge vérifié, support prioritaire (conversations en tête et pastille « Prioritaire » dans `/dashboard/messages`). Premium : illimité, **contrats** (seule formule), annonces en tête. Sans contrat, une candidature sélectionnée se clôt par « Confirmer la mission » (statut `confirmed`, notification `mission_confirmed`, email `send-recruitment-status-email`). Tri des offres : `compareJobs` (sponsorisées, puis Premium, Standard+, Standard). Appliqué aussi en base (migration `20270109090000_company_plan_features` de l'app : `subscription_status` écrit seulement par le serveur ou un admin, création de `contracts` réservée à Premium, `profilelist` et `messages` dès Standard+ ; rien n'est retiré après une baisse de formule).

## Données

Même schéma que l'app (tables listées dans `../wesafe-app/CLAUDE.md`), plus côté site : `admins`, `newsletter_subscribers`, tables du blog. Buckets utilisés : `pro-documents` (KBIS). Edge Functions appelées par l'admin : `send-company-status-email`, `send-kbis-status-email`, `send-document-status-email`, `send-profile-status-email`.

Feature **centres de formation** (implémentée dans l'app, phases 0 à 7) : migrations SQL dans `../wesafe-app/supabase/migrations/` (à lire avant de toucher à ces tables). Points utiles pour le site :

- Tables : `training_centers`, `training_center_documents`, `trainers`, `center_trainers`, `trainer_invitations`, `trainer_documents`, `trainer_category_status`, `training_categories`, `trainings`, `training_sessions`, `training_trainers`, `training_bookings`, `trainer_job_offers`, `trainer_job_applications`.
- File de validation admin : RPC `admin_training_review_queue()` ; décisions : `admin_review_center_document`, `admin_review_trainer_document`, `admin_review_trainer_category`, `admin_set_center_status` (motif obligatoire en cas de refus). Les notifications à l'intéressé sont envoyées **par trigger**, inutile de les créer côté site.
- Justificatifs dans le bucket **privé** `training-documents` (`centers/<id>/…`, `trainers/<id>/…`) : lecture par `createSignedUrl` uniquement (policy admin = `is_wesafe_admin()`).
- Visibilité publique d'une formation calculée en base (`can_view_training`, `is_publishable`) : ne pas la recalculer côté site.
- Toutes les migrations formation de l'app (phases 0 à 7, correctif admin, facturation centres `20261212090000`) sont appliquées sur le projet Supabase (au 10/12/2026).
- Back-office : `dashboard/formation/validation` (file + décisions), `formation/centres` (liste, fiche, statut), `formation/formateurs` (consultation), `formation/statistiques` (centres, formateurs, catalogue, réservations par mois et par catégorie). Helpers : `src/lib/training/training.js` (libellés, statuts, `openTrainingDocument`), composants `formation/_components/training-ui.jsx` (`ReasonDialog`, `DocumentList`…).
- Plans centres `training_centers.subscription_status` : `center_standard` | `center_plus` | `center_premium` ; limites appliquées par triggers, usage via RPC `center_subscription_usage()`. Les messages d'erreur commencent par « Limite de votre abonnement : ».

## Conventions

- Composants fonctionnels, pages client (`"use client"`) qui lisent Supabase directement ; rester cohérent avec la page modifiée plutôt que refactorer.
- Libellés, toasts, commentaires en français ; statuts en base en anglais (`pending` / `verified` / `rejected`…).
- Référentiels métier : dans `src/constants/`, alignés sur `../wesafe-app/constants/` (copie manuelle — penser à répercuter les modifs).
- Commits en Conventional Commits, en français : `feat(billing): …`, `fix(webhook): …`.
- Ne pas modifier `src/components/ui/` sauf besoin réel.

## Fichiers legacy / pièges

- `auth/v1`, `auth/v2`, `dashboard/leads`, `dashboard/coming-soon`, `data/users.ts`, `jobs/_components/data.json` : restes du template.
- `finance/` et `jobs/` réutilisent des copies de la data-table de `users/` (fichiers de ~2 000 lignes quasi identiques).
- Espace candidat `/dashboard/candidat` (accueil, candidatures, formations, profil ; `src/lib/candidate/candidate.js`, layout `CandidateGuard`) : consultation seulement, postuler / messagerie / signature / documents restent dans l'app. `/dashboard/default` y redirige les candidats.
- `src/proxy.disabled.ts` : middleware désactivé.
- `checkIsSuperAdmin` et `server-actions.ts` contiennent `SUPERADMIN_ID` en dur.

## Roadmap web — rattrapage des features de l'app

| Phase | Contenu |
| ----- | ------- |
| ✅ W0. Pont app ↔ site | Session propre au site (`/auth/app`), `/abonnements`, retour vers l'app, domaine de production, routes API authentifiées, page abonnement centre (sans paiement) |
| ✅ W1. Admin formation | `is_wesafe_admin()` lit `admins`, file de validation avec aperçu des justificatifs, centres (fiche + statut), formateurs |
| ✅ W2. Abonnement centres | Checkout, webhook `training_centers.subscription_status`, `training_center_billing` / `training_center_transactions`, portail dédié, paiement sur `/dashboard/abonnement-centre` (Price IDs test ; live à configurer sur Vercel) |
| ✅ W3. Rôle centre sur le web | Accueil `/dashboard/centre`, fiche `/dashboard/centre/profil` (SIRET/NDA figés une fois vérifié), documents légaux `/dashboard/centre/documents` (envoi, remplacement, renouvellement), sidebar centre, middleware ; cookie `user_role` effacé à la déconnexion et recalculé par `CenterGuard` |
| ✅ W4. Catalogue & réservations centre | Formations (création, publication, archivage), sessions, assignation des formateurs rattachés, réservations (confirmer/refuser/annuler), formateurs et invitations, offres « Formateur … » et candidatures — pages `/dashboard/centre/{formations,reservations,formateurs,recrutement}` |
| ✅ W5. Public | Pages `/formations` (filtres catégorie/département) et `/formations/[id]` (JSON-LD `Course`), page centre `/centres/[id]` (JSON-LD `EducationalOrganization`), formules centres sur `/tarifs#centres`, sitemap (revalidé toutes les heures), liens Formations dans l'en-tête et le pied de page, badges App Store / Google Play |
| ✅ W6. Admin, finance, liens universels | Page admin `/dashboard/contracts` (via `/api/admin/contracts`, super admin), finance incluant les abonnements des centres (renouvellements journalisés via `invoice.paid`), `/dashboard/formation/statistiques`, liens universels `/.well-known/apple-app-site-association` et `assetlinks.json` |
| ✅ W7. Parité app (déc. 2026) | Accueil centre : bandeau « Compte en attente de validation » (`centerBanner`), statistiques Plus/Premium sous l'activité (`centre/_components/center-stats.jsx`, `centerHasStats`) ; libellés K-BIS / RC PRO ; admin : badge « Débutant » (`profiles.is_beginner`) ; public : section « Vous débutez dans la sécurité ? » sur `/formations` (`BEGINNER_TRAINING_CATEGORIES`) |

## Espace centre de formation (W3)

- Pages sous `src/app/(main)/dashboard/centre/` (layout `CenterGuard`), logique dans `src/lib/training/center.js` : référentiel des 4 documents (copie de `wesafe-app/constants/trainingRequirements.js`, garder aligné), document « courant », bandeau d'état, envoi dans `training-documents/centers/<id>/` puis ligne `training_center_documents` (statut `pending` forcé en base).
- Remplacer un document en attente : nouveau fichier envoyé **avant** la suppression de l'ancien (index unique : un seul `pending` par type).
- Le cookie `user_role` n'est qu'un aiguillage : s'il est périmé, `CenterGuard` et `/dashboard/default` le recalculent pour éviter une boucle de redirection avec le middleware.
- **Catalogue (W4)** : référentiel dans `src/lib/training/catalog.js` (statuts, financements, lieux, documents exigés des formateurs par catégorie — copie de `wesafe-app/constants/trainingCatalog.js` et `trainingRequirements.js`, garder aligné). Toutes les règles (limites d'abonnement, transitions de réservation, places, publication) sont appliquées **en base** : l'interface ne fait que prévenir. `toastError()` reconnaît les messages « Limite de votre abonnement : … » (lien vers les offres) et les erreurs métier `P0001`.
- **Suivi du règlement des inscriptions** (migration `20270112090000` de l'app, déclaratif) : sur `/dashboard/centre/reservations`, le centre renseigne le statut (`PAYMENT_STATUS` : à régler, financement en cours / refusé, partiellement réglé, payé, financé), le payeur ou financeur (`PAYMENT_METHODS` : candidat, CPF, France Travail, OPCO, employeur, région, autre) et une note visible du candidat ; le candidat voit le suivi et l'historique dans `/dashboard/candidat/formations`. Composants `src/components/training/booking-payment.jsx` (miroir de `wesafe-app/components/BookingPayment.jsx`). Règles, historique (`training_booking_payment_events`) et notification + email du candidat en base.
- **Catalogue public (W5)** : pages serveur sous `src/app/(external)/{formations,centres}`, données via `src/lib/training/public.js` (client anonyme, miroir de `wesafe-app/utils/publicTrainings.js`) : formations `published` + `is_publishable` (règle appliquée en base par la RLS) avec au moins une session ouverte, centres Premium en tête. La réservation se fait uniquement dans l'app (badges `src/components/app-store-badges.jsx`). Un centre peut s'inscrire dans l'app ou sur le site. Recherches filtrées en `noindex`.
- **Contrats (W6)** : lus côté serveur par `/api/admin/contracts` (`forbidUnlessSuperAdmin`) avec une liste de colonnes fermée : `candidate_snapshot` / `company_snapshot` contiennent le numéro de sécurité sociale et les pièces d'identité, ne jamais les renvoyer au navigateur. Aperçu du texte dans une iframe `sandbox=""`.
- **Finance (W6)** : `finance/_components/revenue.js` fusionne `transactions` (entreprises) et `training_center_transactions` (centres) et classe chaque ligne (`revenueCategory`). Le webhook écrit `transaction_type` `subscription` / `payment` + `event_type`, les anciens paiements in-app des types détaillés (`subscription_premium_monthly`, `sponsorhip_purchase_…`) : les deux sont reconnus. Paiements des centres : 1er paiement via `checkout.session.completed`, suivants via `invoice.paid` (l'événement doit être coché sur le webhook Stripe).
- **Liens universels (W6)** : `src/app/.well-known/*/route.ts`, générés au build depuis `APPLE_TEAM_ID` et `ANDROID_SHA256_CERT_FINGERPRINTS` (404 si vides). Chemins ouverts dans l'app : `/jobs/*`, `/formations`, `/formations/*` (traduction dans `wesafe-app/app/+native-intent.tsx`). Servis sur `wesafeapp.fr` sans redirection.
- **Inscription d'un centre sur le site** : `/auth/register?role=center` (`auth/register/_components/center-registration.jsx`) — email + code (étapes partagées avec l'entreprise dans `signup-steps.jsx`), fiche du centre (nom, SIRET, NDA, adresse via `AddressField`, téléphone), puis mot de passe. La fiche est validée **avant** `signUp` ; si l'insertion échoue après la création du compte, le formulaire ne refait que l'insertion. `createMyCenter()` (`src/lib/training/center.js`) est le miroir de `wesafe-app/app/createtrainingcenter.jsx` (statut et offre forcés en base, notification admin `training_center_created`). Arrivée sur `/dashboard/centre/documents`.
- **Centre non validé** (`status` ≠ `verified`) : seuls l'accueil, la fiche, les documents légaux et l'abonnement sont accessibles ; formations, réservations, formateurs et recrutement sont grisés dans le menu et l'accueil, et `CenterGuard` affiche un écran verrouillé sur accès direct. Règle unique : `isCenterPathLocked()` (`src/lib/training/center.js`). Verrou côté site uniquement : en base, seule la publication exige un centre vérifié.
- **Logos (centre et entreprise)** : `logo_url` de `training_centers` / `companies`, image dans le bucket public `logos` (`<id>/logo-<horodatage>.jpg`). `LogoUploader` (`dashboard/_components/logo-uploader.jsx`, miroir de `wesafe-app/components/LogoUploader.jsx`) recadre en carré 512 px sur fond blanc (logo entier ou rempli), envoie via `uploadLogo()` (`src/lib/supabase/logo.js`) et émet `LOGO_EVENT` pour mettre à jour la barre latérale.
- **Briques visuelles des espaces centre et entreprise** : `dashboard/_components/space-ui.jsx` (en-tête de page, listes groupées, contrôle segmenté, pastilles, formulaires en deux colonnes, vue liste + détail `SplitView` dont le détail s'ouvre en panneau sur mobile). Réutiliser ces briques plutôt que des cartes ad hoc.
- **Messageries** : composant commun `dashboard/_components/chat/chat-sheet.jsx` (`ChatSheet`, messages normalisés `{ id, sender_id, text, created_at, is_read, pending }`, la logique reste chez l'appelant). Entreprise ↔ candidat : `MessagingSheet` (`dashboard/_components/chat/application-chat.jsx`, table `messages`), ouvert depuis `my-applications` et depuis la boîte de réception `/dashboard/messagerie` (entreprise uniquement ; `/dashboard/messages` est la messagerie support du super admin). Centre ↔ inscrit : `centre/reservations/_components/booking-chat.jsx` (table `training_booking_messages`, migration `20261219090000` de l'app ; offres Plus/Premium via `centerHasMessaging`, règles appliquées en base, notification par trigger). Côté candidat, la messagerie reste dans l'app.
- **Accueils (entreprise `/dashboard/default`, super admin, centre `/dashboard/centre`)** : salutation unique `greeting()` (`src/lib/greeting.js` : « Bonjour » de 5 h à 18 h, sinon « Bonsoir »), date et heure en direct (`dashboard/_components/live-clock.jsx`, `useNow` + `LiveDateTime`), pense-bête `TodoList` (`dashboard/_components/todo-list.jsx`, table `dashboard_todos`, migrations `20270107090000` et `20270108090000` de l'app : RLS propriétaire seul, 200 tâches max, vidée pour les comptes de démo à chaque réinitialisation). Échéance facultative (`due_date`, puis `due_time` heure locale) ; `priority` 1-4 = cases de la matrice d'Eisenhower (1 faire, 2 planifier, 3 traiter vite, 4 plus tard, null = à classer) ; vue Liste / Matrice mémorisée dans localStorage, glisser-déposer entre les cases. Échéance choisie dans `DuePicker` (`dashboard/_components/due-picker.jsx` : raccourcis, calendrier du mois, roues heures / minutes par pas de 5 min).
- Composants partagés de l'espace centre dans `centre/_components/` : `AddressField` (api-adresse, renseigne département et coordonnées), `useConfirm()` (confirmation avant action), `CenterBanner`. Menus d'actions en `DropdownMenu modal={false}` : un menu modal bloquerait les clics après l'ouverture d'une confirmation.
