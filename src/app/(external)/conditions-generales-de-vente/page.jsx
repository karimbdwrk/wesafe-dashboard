import Link from "next/link";

import { CardGreen, CardInfo, LegalPage, SectionTitle, SubTitle } from "@/components/legal/legal-page";
import { euros, ht, htTtc, ttcOf } from "@/lib/billing/format";
import { CENTER_PLANS, COMPANY_PLANS, LAST_MINUTE, SPONSORSHIP, SPONSORSHIP_KEYS } from "@/lib/billing/plans";
import { PLANS } from "@/lib/pricing-data";

// Tous les montants viennent de la grille (src/lib/billing/plans.ts) : prix HT, TTC calculé.
const PREMIUM_CREDITS = COMPANY_PLANS.premium.monthlyLastMinuteCredits;
const PACK = LAST_MINUTE.pack;
const centerPrice = (k) => `${ht(CENTER_PLANS[k].monthlyHT)} / mois ou ${ht(CENTER_PLANS[k].yearlyHT)} / an`;
const centerTtc = (k) => `soit ${ttcOf(CENTER_PLANS[k].monthlyHT)} / mois ou ${ttcOf(CENTER_PLANS[k].yearlyHT)} / an`;
const limit = (n, label) => (n == null ? null : `${n} ${label}`);

import { pageMetadata } from "@/lib/seo";

const TITLE = "Conditions générales de vente";
const DESCRIPTION = "Conditions générales de vente applicables aux offres et abonnements WeSafe.";

export const metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conditions-generales-de-vente",
});

const SECTIONS = [
  { id: "art1", label: "1. Objet & champ d'application" },
  { id: "art2", label: "2. Produits & services" },
  { id: "art3", label: "3. Prix & TVA" },
  { id: "art4", label: "4. Commande & conclusion" },
  { id: "art5", label: "5. Paiement (Stripe)" },
  { id: "art6", label: "6. Facturation" },
  { id: "art7", label: "7. Livraison du service" },
  { id: "art8", label: "8. Droit de rétractation" },
  { id: "art9", label: "9. Résiliation abonnements" },
  { id: "art10", label: "10. Remboursements" },
  { id: "art11", label: "11. Modification des tarifs" },
  { id: "art12", label: "12. Garanties & responsabilité" },
  { id: "art13", label: "13. Données personnelles" },
  { id: "art14", label: "14. Droit applicable" },
];

export default function CGVPage() {
  return (
    <LegalPage
      path="/conditions-generales-de-vente"
      title={<>Conditions Générales de Vente</>}
      meta={
        <>
          Applicables à compter du{" "}
          <strong className="whitespace-nowrap font-medium text-foreground">15 janvier 2027</strong> — Dernière mise à
          jour : <strong className="whitespace-nowrap font-medium text-foreground">26 décembre 2026</strong>
        </>
      }
      sections={SECTIONS}
    >
      {/* ── Art. 1 ── */}
      <section id="art1">
        <SectionTitle>Article 1 – Objet et champ d'application</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les présentes Conditions Générales de Vente (ci-après « CGV ») régissent exclusivement les relations
          commerciales entre <strong>AIZEN SECURITY</strong> (ci-après « WeSafe » ou « l'Éditeur »), SAS au capital de
          10 €, immatriculée sous le SIRET 984 566 083 00015, siège social : 94 Avenue Paul Vaillant Couturier, 94400
          Vitry-sur-Seine, et toute personne morale ou physique (ci-après « le Client ») souscrivant à un ou plusieurs
          des services payants proposés via la Plateforme WeSafe.
        </p>
        <CardInfo>
          <strong>Public cible des CGV :</strong> Les produits commerciaux de WeSafe (abonnements, crédits Last Minute,
          sponsoring) sont destinés <strong>exclusivement aux Entreprises et aux Centres de formation</strong>{" "}
          (personnes morales). L'utilisation de la Plateforme par les Candidats et les Formateurs est entièrement
          gratuite.
        </CardInfo>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Toute commande de service payant implique l'acceptation pleine et entière des présentes CGV, qui prévalent sur
          tout document émanant du Client. Les CGV sont accessibles en permanence sur la Plateforme et envoyées par
          email lors de chaque commande.
        </p>
      </section>

      {/* ── Art. 2 ── */}
      <section id="art2">
        <SectionTitle>Article 2 – Produits et services commercialisés</SectionTitle>

        <SubTitle>2.1 Abonnements Entreprises</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe propose aux Entreprises trois formules d'abonnement. Le nombre d'offres publiées se calcule sur les 30
          derniers jours, annonces Last Minute comprises.
        </p>

        {/* Formules : prix HT, TTC en dessous */}
        <div className="my-6 grid gap-4 sm:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.key}
              className={`flex flex-col gap-3 rounded-2xl p-5 ${plan.highlight ? "border-2 border-primary" : "border border-foreground/10"}`}
            >
              <span
                className={`self-start rounded-full px-2.5 py-0.5 font-bold text-xs uppercase tracking-wide ${plan.highlight ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/75"}`}
              >
                {plan.name}
              </span>
              <div>
                <span className="font-bold text-3xl text-foreground">{euros(plan.monthlyHT)}</span>
                <span className="text-foreground/75 text-sm">{plan.monthlyHT ? " HT/mois" : "/mois"}</span>
              </div>
              <p className="text-foreground/75 text-xs">
                {plan.monthlyHT ? (
                  <>
                    soit {ttcOf(plan.monthlyHT)} · ou <strong>{ht(plan.yearlyHT)}/an</strong> ({ttcOf(plan.yearlyHT)},{" "}
                    {plan.freeMonths} mois offerts)
                  </>
                ) : (
                  "Accès de base, sans engagement"
                )}
              </p>
              <ul className="space-y-1 text-foreground/75 text-sm">
                {plan.features.map((f) => (
                  <li key={f.label} className="flex items-center gap-1.5">
                    <span className="font-bold text-primary text-xs">✓</span>
                    {f.label}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le <strong>badge « Entreprise vérifiée »</strong> est attribué à toute Entreprise dont le compte a été validé
          par WeSafe (Article 6 des CGU), quelle que soit sa formule.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          <strong>Changement de formule :</strong> le passage à une formule supérieure (ou du mensuel à l'annuel) prend
          effet immédiatement ; la différence de prix pour la période en cours est facturée au prorata. Le passage à une
          formule inférieure (ou de l'annuel au mensuel) prend effet à la fin de la période déjà payée. Une Entreprise
          ne peut détenir qu'un abonnement à la fois.
        </p>

        <SubTitle>2.2 Abonnements Centres de formation</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe propose aux Centres de formation trois formules d'abonnement. Les limites portent sur les sessions
          publiées simultanément, les formateurs rattachés et les offres de recrutement de formateur publiées sur 30
          jours glissants ; <strong>les réservations sont illimitées</strong> sur toutes les formules.
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Formule", "Prix HT", "Principales fonctionnalités"].map((h) => (
                  <th
                    key={h}
                    className="border-foreground/10 border-b py-3 pr-4 text-left font-semibold text-foreground"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "Standard",
                  "Gratuit",
                  null,
                  [
                    limit(CENTER_PLANS.center_standard.maxActiveSessions, "sessions actives"),
                    limit(CENTER_PLANS.center_standard.maxTrainers, "formateurs rattachés"),
                    limit(CENTER_PLANS.center_standard.maxTrainerOffers30d, "offres de formateur sur 30 jours"),
                    "réservations illimitées",
                  ].join(", "),
                ],
                [
                  "Plus",
                  centerPrice("center_plus"),
                  centerTtc("center_plus"),
                  [
                    limit(CENTER_PLANS.center_plus.maxActiveSessions, "sessions actives"),
                    limit(CENTER_PLANS.center_plus.maxTrainers, "formateurs"),
                    limit(CENTER_PLANS.center_plus.maxTrainerOffers30d, "offres de formateur sur 30 jours"),
                    "rappels J-7 et J-1 aux inscrits, statistiques d'activité, messagerie avec les inscrits, liste d'émargement PDF, support par messagerie",
                  ].join(", "),
                ],
                [
                  "Premium",
                  centerPrice("center_premium"),
                  centerTtc("center_premium"),
                  "Sessions, formateurs et offres de formateur illimités, mise en avant dans le catalogue, recyclages ciblés, tous les avantages Plus",
                ],
              ].map(([plan, prix, prixTtc, desc]) => (
                <tr key={plan} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top font-medium text-foreground">{plan}</td>
                  <td className="py-3 pr-4 align-top font-semibold text-foreground md:whitespace-nowrap">
                    {prix}
                    {prixTtc && <span className="block font-normal text-foreground/60 text-xs">{prixTtc}</span>}
                  </td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le <strong>badge « Centre vérifié »</strong> est attribué à tout Centre de formation validé par WeSafe, quelle
          que soit sa formule. Les règles de changement de formule de l'article 2.1 s'appliquent aux Centres.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          <strong>Recyclages ciblés (Premium) :</strong> WeSafe informe les Candidats qui l'ont accepté, et dont une
          carte ou un certificat (CNAPS, SSIAP, SST) arrive à échéance, des sessions ouvertes dans leur région. Le
          Centre ne reçoit jamais la liste ni les coordonnées des Candidats concernés.
        </p>
        <CardInfo>
          <strong>Prix des formations :</strong> le prix d'une formation affiché sur la Plateforme est indicatif et fixé
          par le Centre. Le Candidat règle la formation <strong>directement auprès du Centre</strong> (financements CPF,
          France Travail ou OPCO selon ce que le Centre accepte). WeSafe n'encaisse aucune somme au titre des
          formations, ne prélève aucune commission et n'est pas partie au contrat de formation.
        </CardInfo>

        <SubTitle>2.3 Crédits « Last Minute »</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les crédits Last Minute permettent aux Entreprises, quelle que soit leur formule, de publier des annonces
          urgentes dont la mission débute dans moins de 7 jours. Un crédit est consommé à chaque publication d'une
          annonce Last Minute ; sans crédit disponible, la publication est bloquée. Les crédits s'achètent à l'unité ou
          par pack depuis la page Facturation du site ; une annonce Last Minute peut aussi être payée au moment de sa
          publication, par l'achat d'un crédit à l'unité aussitôt utilisé.
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Achat", "Quantité", "Prix HT", "Prix TTC", "Validité"].map((h) => (
                  <th
                    key={h}
                    className="border-foreground/10 border-b py-3 pr-4 text-left font-semibold text-foreground"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "Crédit à l'unité",
                  `1 à ${LAST_MINUTE.maxUnitsPerPurchase} crédits`,
                  `${ht(LAST_MINUTE.unitHT)} / crédit`,
                  `${ttcOf(LAST_MINUTE.unitHT)} / crédit`,
                ],
                [
                  "Pack Last Minute",
                  `${PACK.credits} crédits`,
                  `${ht(PACK.priceHT)} (${euros(PACK.priceHT / PACK.credits)} / crédit)`,
                  ttcOf(PACK.priceHT),
                ],
              ].map(([name, qty, priceHt, priceTtc]) => (
                <tr key={name} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 font-medium text-foreground">{name}</td>
                  <td className="py-3 pr-4 text-foreground/75">{qty}</td>
                  <td className="py-3 pr-4 font-semibold text-foreground">{priceHt}</td>
                  <td className="py-3 pr-4 text-foreground/75">{priceTtc}</td>
                  <td className="py-3 pr-4 text-foreground/75">
                    {LAST_MINUTE.purchaseValidityMonths} mois à compter de l'achat
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          <strong>Crédits inclus dans la formule Premium :</strong> {PREMIUM_CREDITS} crédits Last Minute par mois
          d'abonnement. Au début de chaque mois d'abonnement (pour un abonnement annuel : chaque mois à la date
          anniversaire de la souscription), le solde de ces crédits est remis à {PREMIUM_CREDITS} : ils ne se cumulent
          pas d'un mois sur l'autre. Ils sont accordés dès la souscription ou le passage à Premium, sont utilisés avant
          les crédits achetés, et expirent à la fin du mois d'abonnement ou dès que l'abonnement Premium prend fin
          (formule inférieure, résiliation ou défaut de paiement).
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          <strong>Ordre d'utilisation :</strong> crédits Premium du mois, puis les autres crédits par date d'expiration
          la plus proche, puis les crédits sans date d'expiration (crédits offerts par WeSafe à titre commercial, dont
          la date éventuelle est indiquée au Client).
        </p>
        <CardInfo>
          Les crédits non utilisés à l'expiration de leur période de validité sont{" "}
          <strong>perdus sans remboursement</strong>. Les crédits sont attachés au compte Entreprise et non
          transférables.
        </CardInfo>

        <SubTitle>2.4 Sponsoring d'annonces (boost de visibilité)</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          L'option de sponsoring, proposée depuis l'espace Entreprise du site, permet de mettre en avant une annonce
          spécifique dans les résultats de recherche et en page d'accueil de la Plateforme, afin d'augmenter sa
          visibilité auprès des Candidats.
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Durée de sponsoring", "Prix HT", "Prix TTC", "Description"].map((h) => (
                  <th
                    key={h}
                    className="border-foreground/10 border-b py-3 pr-4 text-left font-semibold text-foreground"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SPONSORSHIP_KEYS.map((k) => [
                SPONSORSHIP[k].label,
                ht(SPONSORSHIP[k].priceHT),
                ttcOf(SPONSORSHIP[k].priceHT),
                `Mise en avant pendant ${SPONSORSHIP[k].days} jours calendaires`,
              ]).map(([dur, prix, prixTtc, desc]) => (
                <tr key={dur} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 font-medium text-foreground">{dur}</td>
                  <td className="py-3 pr-4 font-semibold text-foreground">{prix}</td>
                  <td className="py-3 pr-4 text-foreground/75">{prixTtc}</td>
                  <td className="py-3 pr-4 text-foreground/75">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le sponsoring prend effet dès la validation du paiement. La durée commence à courir à compter de la date
          d'activation effective. L'annonce sponsorisée doit être conforme aux CGU de la Plateforme ; tout manquement
          peut entraîner la suspension du sponsoring sans remboursement.
        </p>
      </section>

      {/* ── Art. 3 ── */}
      <section id="art3">
        <SectionTitle>Article 3 – Prix et TVA</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les prix sont indiqués en <strong>euros (€) hors taxes (HT)</strong> ; la TVA au taux légal en vigueur en
          France (actuellement <strong>20 %</strong>) s'y ajoute. Le prix toutes taxes comprises (TTC) est affiché à
          côté de chaque prix HT et rappelé avant le paiement. Par exemple, la formule Standard+ mensuelle coûte{" "}
          {htTtc(COMPANY_PLANS.standard_plus.monthlyHT)}.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          La décomposition HT / TVA apparaît sur chaque facture émise par WeSafe. Les Entreprises soumises à la TVA
          peuvent déduire la TVA facturée dans les conditions du droit commun.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe se réserve le droit de modifier ses tarifs à tout moment. Toute modification est notifiée au Client
          selon les modalités de l'Article 11.
        </p>
      </section>

      {/* ── Art. 4 ── */}
      <section id="art4">
        <SectionTitle>Article 4 – Commande et conclusion du contrat</SectionTitle>
        <SubTitle>4.1 Processus de commande</SubTitle>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          Aucun achat n'est réalisé dans l'application mobile. La commande se déroule sur le site{" "}
          <strong>wesafeapp.fr</strong>, depuis l'espace du Client (page Facturation pour les Entreprises, page
          Abonnement pour les Centres de formation) ; les écrans d'abonnement et de crédits de l'application y renvoient
          :
        </p>
        <ol className="mb-4 list-decimal space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/60">
          <li>
            Sélection de la formule ou du produit souhaité (abonnement, crédits, annonce Last Minute ou sponsoring)
          </li>
          <li>Récapitulatif de commande avec affichage du prix TTC et des conditions applicables</li>
          <li>Saisie des informations de paiement sur la page de paiement sécurisée de Stripe</li>
          <li>Confirmation de commande par la validation du paiement</li>
          <li>Envoi immédiat d'un email de confirmation avec récapitulatif et facture</li>
        </ol>
        <SubTitle>4.2 Conclusion du contrat</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le contrat de vente est réputé conclu à la date de confirmation du paiement par Stripe et de réception de
          l'email de confirmation par le Client. L'Éditeur se réserve le droit de refuser toute commande pour motif
          légitime (compte suspendu, fraude suspectée, etc.).
        </p>
      </section>

      {/* ── Art. 5 ── */}
      <section id="art5">
        <SectionTitle>Article 5 – Modalités de paiement</SectionTitle>
        <SubTitle>5.1 Prestataire de paiement</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les paiements sont traités par <strong>Stripe, Inc.</strong> (510 Townsend Street, San Francisco, CA 94103,
          États-Unis), prestataire de services de paiement certifié PCI-DSS niveau 1. WeSafe ne stocke jamais les
          données bancaires complètes du Client sur ses propres serveurs ; ces données sont exclusivement gérées par
          Stripe.
        </p>
        <SubTitle>5.2 Moyens de paiement acceptés</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Carte bancaire (Visa, Mastercard, American Express)</li>
          <li>Selon l'appareil et le navigateur, Apple Pay ou Google Pay lorsque Stripe les propose</li>
        </ul>
        <SubTitle>5.3 Abonnements — prélèvement automatique</SubTitle>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          Lors de la souscription à un abonnement, le Client autorise Stripe à effectuer des prélèvements automatiques
          aux échéances suivantes :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Formule mensuelle :</strong> prélèvement le même jour de chaque mois
          </li>
          <li>
            <strong>Formule annuelle :</strong> prélèvement unique le jour de la souscription, puis à l'anniversaire
          </li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          En cas d'échec de prélèvement, Stripe effectue des relances automatiques (3 tentatives sur 7 jours). Après
          échec définitif, l'abonnement est automatiquement suspendu et le Client est notifié par email.
        </p>
        <SubTitle>5.4 Sécurité des paiements</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Toutes les transactions sont sécurisées par le protocole TLS et le système d'authentification forte des
          paiements (3D Secure v2) conformément à la DSP2 (Directive 2015/2366/UE).
        </p>
      </section>

      {/* ── Art. 6 ── */}
      <section id="art6">
        <SectionTitle>Article 6 – Facturation</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Une <strong>facture électronique</strong> est générée automatiquement et envoyée à l'adresse email du compte
          Client immédiatement après chaque paiement. Les factures sont également accessibles depuis la page Facturation
          (Entreprises) ou Abonnement (Centres de formation) de l'espace du Client sur le site.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les factures mentionnent : date de transaction, désignation du service, prix HT, TVA applicable (20 %), prix
          TTC, numéro de TVA intracommunautaire de WeSafe, ainsi que les informations légales de la société.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le Client est responsable de la mise à jour de ses informations de facturation (raison sociale, adresse,
          numéro de TVA) depuis les paramètres de son compte.
        </p>
      </section>

      {/* ── Art. 7 ── */}
      <section id="art7">
        <SectionTitle>Article 7 – Livraison du service</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les services WeSafe étant des services numériques dématérialisés, leur « livraison » s'entend comme
          l'activation effective des fonctionnalités souscrites sur le compte du Client.
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Abonnements :</strong> activation immédiate après confirmation du paiement (en principe dans les 5
            minutes)
          </li>
          <li>
            <strong>Crédits Last Minute :</strong> crédits crédités sur le compte dans les 5 minutes suivant le paiement
            ; une annonce Last Minute payée à l'unité est publiée dès la confirmation du paiement
          </li>
          <li>
            <strong>Sponsoring :</strong> activation dans un délai maximum de 2 heures ouvrées suivant la confirmation
            du paiement
          </li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          En cas de délai d'activation supérieur, le Client peut contacter le support WeSafe à{" "}
          <a href="mailto:support@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            support@wesafeapp.fr
          </a>
          .
        </p>
      </section>

      {/* ── Art. 8 ── */}
      <section id="art8">
        <SectionTitle>Article 8 – Droit de rétractation</SectionTitle>
        <SubTitle>8.1 Exclusion du droit de rétractation — Entreprises (B2B)</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Conformément à l'article L. 221-3 du Code de la consommation, le droit de rétractation prévu aux articles L.
          221-18 et suivants du même Code <strong>ne s'applique pas</strong> aux contrats conclus entre professionnels
          dans le cadre de leur activité principale. Les Entreprises clientes de WeSafe agissant en tant que
          professionnels ne bénéficient donc d'
          <strong>aucun droit légal de rétractation</strong>.
        </p>
        <SubTitle>8.2 Droit de rétractation — Personnes physiques consommateurs</SubTitle>
        <CardGreen>
          Dans le cas exceptionnel où un consommateur (personne physique n'agissant pas dans le cadre de son activité
          professionnelle) souscrirait à un service payant, celui-ci bénéficierait d'un droit de rétractation de{" "}
          <strong>14 jours calendaires</strong> à compter de la date de souscription (article L. 221-18 C. conso.).
        </CardGreen>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Toutefois, conformément à l'article L. 221-28 12° du Code de la consommation,{" "}
          <strong>le droit de rétractation est exclu</strong> pour les contenus numériques dont l'exécution a commencé
          avec l'accord préalable et exprès du Client, qui a reconnu perdre son droit de rétractation. Cette
          reconnaissance est recueillie lors du processus de commande par une case à cocher dédiée.
        </p>
        <SubTitle>8.3 Formulaire de rétractation</SubTitle>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          Pour les cas où le droit de rétractation serait applicable, le Client peut notifier sa décision à{" "}
          <a href="mailto:retractation@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            retractation@wesafeapp.fr
          </a>{" "}
          :
        </p>
        <div className="my-4 whitespace-pre-line rounded-lg border border-foreground/10 bg-muted/40 p-4 font-mono text-foreground/75 text-sm leading-relaxed">
          {`À l'attention de [NOM DE LA SOCIÉTÉ], [ADRESSE]

Je/Nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la prestation de service suivante :
Commandée le (*) / reçue le (*) : ___________
Nom du consommateur : ___________
Adresse du consommateur : ___________
Signature du consommateur (uniquement en cas de notification sur papier) : ___________
Date : ___________

(*) Rayez la mention inutile.`}
        </div>
      </section>

      {/* ── Art. 9 ── */}
      <section id="art9">
        <SectionTitle>Article 9 – Résiliation des abonnements</SectionTitle>
        <SubTitle>9.1 Résiliation mensuelle</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les abonnements mensuels peuvent être résiliés à tout moment depuis l'espace du Client sur le site (page
          Facturation ou Abonnement) ou, pour les Entreprises, depuis l'écran Abonnement de l'application. La
          résiliation prend effet à la <strong>fin de la période en cours</strong> déjà facturée. Aucun remboursement au
          prorata n'est effectué pour le mois en cours.
        </p>
        <SubTitle>9.2 Résiliation annuelle</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les abonnements annuels sont souscrits pour une période ferme de 12 mois. Le Client peut résilier à tout
          moment, mais la résiliation ne prendra effet qu'à l'échéance annuelle. Aucun remboursement des mois restants
          n'est effectué, sauf cas prévus à l'Article 10.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le Client recevra un email de rappel 30 jours avant le renouvellement automatique de son abonnement annuel.
        </p>
        <SubTitle>9.3 Résiliation par WeSafe</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe se réserve le droit de résilier un abonnement avec effet immédiat en cas de violation des CGU (fraude,
          falsification de documents, non-paiement persistant), sans préjudice des sommes dues.
        </p>
        <SubTitle>9.4 Effets de la résiliation</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          À la date d'effet de la résiliation, le compte passe automatiquement sur la formule Standard gratuite : les
          fonctionnalités de la formule payante sont désactivées et les limites de la formule Standard s'appliquent de
          nouveau (nombre d'offres, de sessions, de formateurs). Les données du Client sont conservées. Les crédits Last
          Minute achetés ou offerts et non utilisés restent utilisables jusqu'à leur expiration ; les crédits inclus
          dans la formule Premium expirent à la fin de l'abonnement Premium. Tous les crédits sont perdus en cas de
          clôture du compte.
        </p>
      </section>

      {/* ── Art. 10 ── */}
      <section id="art10">
        <SectionTitle>Article 10 – Remboursements</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          En règle générale, WeSafe n'effectue pas de remboursement des sommes versées. Par exception, un remboursement
          peut être accordé dans les cas suivants :
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                <th className="border-foreground/10 border-b py-3 pr-4 text-left font-semibold text-foreground">Cas</th>
                <th className="border-foreground/10 border-b py-3 pr-4 text-left font-semibold text-foreground">
                  Traitement
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "Double facturation avérée (erreur technique Stripe)",
                  "Remboursement intégral du doublon dans un délai de 5 à 10 jours ouvrés",
                ],
                [
                  "Indisponibilité majeure du service (> 72h consécutives, hors maintenance planifiée)",
                  "Remboursement au prorata de la durée d'indisponibilité pour les abonnements en cours",
                ],
                [
                  "Résiliation annuelle dans les 7 premiers jours (cooling-off interne WeSafe)",
                  "Remboursement intégral au prorata, accordé à titre commercial, sous réserve qu'aucune fonctionnalité exclusive n'ait été utilisée",
                ],
                [
                  "Exercice du droit de rétractation (consommateurs uniquement — Art. 8.2)",
                  "Remboursement intégral dans un délai de 14 jours par reversement sur la carte utilisée",
                ],
                [
                  "Crédits Last Minute non utilisés en cas de clôture du compte à l'initiative de WeSafe sans faute du Client",
                  "Remboursement au prorata des crédits restants",
                ],
              ].map(([cas, traitement]) => (
                <tr key={cas} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top text-foreground/75">{cas}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{traitement}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Pour toute demande de remboursement, contacter :{" "}
          <a href="mailto:facturation@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            facturation@wesafeapp.fr
          </a>{" "}
          avec la référence de commande (numéro de facture Stripe).
        </p>
      </section>

      {/* ── Art. 11 ── */}
      <section id="art11">
        <SectionTitle>Article 11 – Modification des tarifs</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe se réserve le droit de modifier ses tarifs à tout moment. Toute modification tarifaire est notifiée aux
          Clients concernés par email et notification in-app avec un préavis minimum de{" "}
          <strong>30 jours calendaires</strong> avant son entrée en vigueur.
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Abonnements mensuels :</strong> le nouveau tarif s'applique à la prochaine échéance suivant
            l'expiration du préavis de 30 jours.
          </li>
          <li>
            <strong>Abonnements annuels :</strong> le nouveau tarif s'applique au prochain renouvellement annuel suivant
            la notification.
          </li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Si le Client n'accepte pas les nouveaux tarifs, il peut résilier son abonnement avant la date d'entrée en
          vigueur du nouveau tarif, sans pénalité, selon les modalités de l'Article 9.
        </p>
      </section>

      {/* ── Art. 12 ── */}
      <section id="art12">
        <SectionTitle>Article 12 – Garanties et limitation de responsabilité</SectionTitle>
        <SubTitle>12.1 Garantie de conformité</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe garantit que les services payants fournis sont conformes à leur description au moment de la commande.
          En cas de non-conformité constatée, le Client doit notifier WeSafe dans un délai de <strong>30 jours</strong>{" "}
          suivant la découverte du défaut.
        </p>
        <SubTitle>12.2 Limitation de responsabilité</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          La responsabilité de WeSafe au titre des CGV est limitée au montant total payé par le Client durant les{" "}
          <strong>12 mois précédant</strong> le fait générateur du dommage. WeSafe ne saurait être tenu responsable de
          préjudices indirects (perte de chiffre d'affaires, perte de profit, perte de chance de recrutement, etc.).
        </p>
        <SubTitle>12.3 Force majeure</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe ne pourra être tenu responsable de tout retard ou inexécution résultant d'un cas de force majeure au
          sens de l'article 1218 du Code civil (pandémie, catastrophe naturelle, panne majeure d'infrastructure réseau,
          décision gouvernementale, etc.).
        </p>
      </section>

      {/* ── Art. 13 ── */}
      <section id="art13">
        <SectionTitle>Article 13 – Données personnelles liées aux transactions</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Dans le cadre des transactions commerciales, WeSafe collecte et traite les données nécessaires à la gestion
          des abonnements et des paiements : nom du responsable de compte, email de facturation, SIRET, historique des
          achats, référence de transaction Stripe.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Ces données sont conservées pendant <strong>5 ans</strong> à compter de la date de la transaction,
          conformément aux obligations comptables et fiscales françaises (articles L. 123-22 et L. 102 B du LPF).
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le traitement complet des données personnelles est décrit dans les{" "}
          <Link
            href="/conditions-generales-d-utilisation#art9"
            className="text-primary underline-offset-2 hover:underline"
          >
            CGU — Article 9
          </Link>{" "}
          et dans la{" "}
          <Link href="/politique-de-confidentialite" className="text-primary underline-offset-2 hover:underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </section>

      {/* ── Art. 14 ── */}
      <section id="art14">
        <SectionTitle>Article 14 – Droit applicable et règlement des litiges</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les présentes Conditions Générales de Vente sont soumises au droit français. Tout litige relatif à leur
          interprétation ou à leur exécution relève, à défaut d'accord amiable, de la compétence exclusive du{" "}
          <strong>Tribunal de Commerce de Créteil</strong> (pour les litiges entre professionnels).
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Pour les litiges avec des consommateurs, et conformément aux articles L. 611-1 et suivants du Code de la
          consommation, le Client peut recourir à la médiation de la consommation auprès de : Médiateur du e-commerce de
          la FEVAD —{" "}
          <a
            href="https://www.mediateurfevad.fr"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-2 hover:underline"
          >
            www.mediateurfevad.fr
          </a>
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Plateforme européenne de règlement en ligne des litiges :{" "}
          <a
            href="https://ec.europa.eu/consumers/odr"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-2 hover:underline"
          >
            ec.europa.eu/consumers/odr
          </a>
          .
        </p>
      </section>
    </LegalPage>
  );
}
