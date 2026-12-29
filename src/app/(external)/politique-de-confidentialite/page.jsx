import Link from "next/link";

import {
  BadgeCandidat,
  BadgeCentre,
  BadgePro,
  CardGreen,
  CardInfo,
  CardRgpd,
  CardWarn,
  LegalPage,
  SectionTitle,
  SubTitle,
} from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/seo";

const TITLE = "Politique de confidentialité";
const DESCRIPTION = "Comment WeSafe collecte, utilise et protège vos données personnelles conformément au RGPD.";

export const metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: "/politique-de-confidentialite" });

const SECTIONS = [
  { id: "s1", label: "1. Qui sommes-nous ?" },
  { id: "s2", label: "2. Données collectées" },
  { id: "s3", label: "3. Données sensibles" },
  { id: "s4", label: "4. Finalités & bases légales" },
  { id: "s5", label: "5. Durées de conservation" },
  { id: "s6", label: "6. Partage des données" },
  { id: "s7", label: "7. Transferts hors UE" },
  { id: "s8", label: "8. Sécurité" },
  { id: "s9", label: "9. Vos droits" },
  { id: "s10", label: "10. Cookies & stockage local" },
  { id: "s11", label: "11. Mineurs" },
  { id: "s12", label: "12. Notifications push" },
  { id: "s13", label: "13. Modifications" },
  { id: "s14", label: "14. Contact données personnelles" },
];

function RightBadge({ children }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-muted px-2.5 py-0.5 font-semibold text-foreground text-xs">
      {children}
    </span>
  );
}

export default function PolitiqueConfidentialitePage() {
  return (
    <LegalPage
      path="/politique-de-confidentialite"
      title={<>Politique de Confidentialité</>}
      meta={
        <>
          Conforme au RGPD (UE) 2016/679 et à la loi Informatique et Libertés — Dernière mise à jour :{" "}
          <strong className="whitespace-nowrap font-medium text-foreground">29 décembre 2026</strong>
        </>
      }
      sections={SECTIONS}
    >
      <CardRgpd>
        <strong>Résumé accessible :</strong> WeSafe collecte vos données uniquement pour faire fonctionner la plateforme
        de mise en relation et de formation dans le secteur de la sécurité privée. Certaines données sont sensibles
        (pièce d'identité, numéro de sécurité sociale, cartes CNAPS) — elles sont collectées parce que la loi l'exige
        pour exercer dans ce secteur. Vos données ne sont <strong>jamais vendues</strong>. Vous pouvez accéder, modifier
        ou supprimer vos données à tout moment. Votre profil n'est visible que des entreprises et centres de formation
        avec qui vous êtes en relation, et votre numéro de sécurité sociale n'est transmis qu'à l'employeur, dans votre
        contrat de travail.
      </CardRgpd>

      {/* ── 1 ── */}
      <section id="s1">
        <SectionTitle>1. Qui sommes-nous ?</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe est une plateforme numérique de mise en relation entre des professionnels de la sécurité privée
          (agents, opérateurs, formateurs), des entreprises du secteur et des centres de formation aux métiers de la
          sécurité, éditée par :
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <tbody>
              {[
                ["Société", "AIZEN SECURITY"],
                ["Forme juridique", "SAS (Société par Actions Simplifiée)"],
                ["Siège social", "94 Avenue Paul Vaillant Couturier, 94400 Vitry-sur-Seine"],
                ["SIRET", "984 566 083 00015"],
                [
                  "Email général",
                  <a
                    key="email"
                    href="mailto:contact@wesafeapp.fr"
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    contact@wesafeapp.fr
                  </a>,
                ],
                [
                  "Contact données personnelles",
                  <a
                    key="dpo"
                    href="mailto:dpo@wesafeapp.fr"
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    dpo@wesafeapp.fr
                  </a>,
                ],
              ].map(([label, value]) => (
                <tr key={label} className="border-foreground/10 border-b last:border-0">
                  <td className="w-40 py-3 pr-4 align-top font-medium text-foreground">{label}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          En tant que <strong>responsable du traitement</strong> au sens de l'article 4 du RGPD, AIZEN SECURITY
          détermine les finalités et les moyens des traitements de données personnelles décrits dans la présente
          politique.
        </p>
      </section>

      {/* ── 2 ── */}
      <section id="s2">
        <SectionTitle>2. Quelles données collectons-nous ?</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Nous collectons uniquement les données strictement nécessaires au fonctionnement de la Plateforme (
          <em>principe de minimisation</em> — art. 5.1.c RGPD).
        </p>

        <SubTitle>2.1 Données collectées lors de l'inscription</SubTitle>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Donnée", "Profil concerné", "Obligatoire"].map((h) => (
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
                {
                  data: "Adresse e-mail",
                  users: ["both", "centre"],
                  required: true,
                },
                {
                  data: "Mot de passe (haché, non lisible)",
                  users: ["both", "centre"],
                  required: true,
                },
                {
                  data: "Prénom, nom",
                  users: ["both"],
                  required: true,
                },
                {
                  data: "Date de naissance",
                  users: ["cand"],
                  required: true,
                },
                {
                  data: "Genre",
                  users: ["cand"],
                  required: true,
                },
                {
                  data: "Adresse (code postal, ville, commune, département, région)",
                  users: ["cand"],
                  required: true,
                },
                {
                  data: "Taille (cm), poids (kg)",
                  users: ["cand"],
                  required: true,
                  note: "réglementation CNAPS",
                },
                {
                  data: "Nom de la société, SIRET",
                  users: ["pro"],
                  required: true,
                },
                {
                  data: "Nom du centre, SIRET, numéro de déclaration d'activité (NDA), coordonnées",
                  users: ["centre"],
                  required: true,
                },
              ].map((row) => (
                <tr key={row.data} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.data}</td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex flex-wrap gap-1">
                      {(row.users.includes("both") || row.users.includes("cand")) && <BadgeCandidat />}
                      {(row.users.includes("both") || row.users.includes("pro")) && <BadgePro />}
                      {row.users.includes("centre") && <BadgeCentre />}
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-top">
                    {row.required ? (
                      <span className="font-medium text-red-700 dark:text-red-400">
                        Oui
                        {row.note && <span className="ml-1 font-normal text-foreground/60 text-xs">({row.note})</span>}
                      </span>
                    ) : (
                      <span className="text-foreground/75">Facultatif</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SubTitle>2.2 Données renseignées ultérieurement (profil)</SubTitle>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Donnée", "Profil concerné", "Obligatoire"].map((h) => (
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
                {
                  data: "Photo de profil / logo",
                  users: ["both", "centre"],
                },
                {
                  data: "Langues parlées",
                  users: ["cand"],
                },
                {
                  data: "Catégories de permis de conduire",
                  users: ["cand"],
                },
                {
                  data: "Expériences professionnelles (CV)",
                  users: ["cand"],
                },
                {
                  data: "Métiers recherchés, mention « Je débute dans la sécurité »",
                  users: ["cand"],
                },
                {
                  data: "Préférences : profil public (désactivé par défaut), alertes de recyclage (proposées à l'inscription, désactivables à tout moment)",
                  users: ["cand"],
                },
                {
                  data: "Description de l'entreprise",
                  users: ["pro"],
                },
                {
                  data: "Description du centre, formations et sessions publiées",
                  users: ["centre"],
                },
              ].map((row) => (
                <tr key={row.data} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.data}</td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex flex-wrap gap-1">
                      {(row.users.includes("both") || row.users.includes("cand")) && <BadgeCandidat />}
                      {(row.users.includes("both") || row.users.includes("pro")) && <BadgePro />}
                      {row.users.includes("centre") && <BadgeCentre />}
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-top text-foreground/75">Facultatif</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SubTitle>2.3 Documents transmis pour vérification</SubTitle>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Document", "Profil concerné", "Finalité"].map((h) => (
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
                {
                  doc: "Pièce d'identité (CNI recto/verso ou passeport)",
                  users: ["cand"],
                  fin: "Vérification d'identité & droit au travail",
                },
                {
                  doc: "Numéro de sécurité sociale (NIR, 15 chiffres)",
                  users: ["cand"],
                  fin: "Identification réglementaire, contrats, DSN",
                },
                {
                  doc: "Carte vitale ou attestation SS",
                  users: ["cand"],
                  fin: "Vérification d'affiliation SS",
                },
                {
                  doc: "Carte professionnelle CNAPS (photo + numéro + validité)",
                  users: ["cand"],
                  fin: "Vérification de l'habilitation professionnelle",
                },
                {
                  doc: "Diplômes et certifications (SSIAP, SST, etc.)",
                  users: ["cand"],
                  fin: "Vérification de qualification",
                },
                {
                  doc: "Documents de formateur (carte CNAPS de formateur, attestations, diplômes par spécialité)",
                  users: ["cand"],
                  fin: "Vérification des Formateurs avant publication des formations",
                },
                {
                  doc: "Attestation NDA, K-bis, attestation URSSAF, attestation RC professionnelle",
                  users: ["centre"],
                  fin: "Vérification du Centre de formation",
                },
                {
                  doc: "Extrait KBIS (PDF)",
                  users: ["pro"],
                  fin: "Vérification d'existence légale",
                },
                {
                  doc: "Tampon d'entreprise (image convertie sur l'appareil)",
                  users: ["pro"],
                  fin: "Apposition sur les contrats",
                },
                {
                  doc: "Signature manuscrite numérisée",
                  users: ["both"],
                  fin: "Signature électronique des contrats",
                },
              ].map((row) => (
                <tr key={row.doc} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.doc}</td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex flex-wrap gap-1">
                      {(row.users.includes("both") || row.users.includes("cand")) && <BadgeCandidat />}
                      {(row.users.includes("both") || row.users.includes("pro")) && <BadgePro />}
                      {row.users.includes("centre") && <BadgeCentre />}
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.fin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SubTitle>2.4 Données générées par l'utilisation</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Candidatures soumises et leur statut (acceptée, refusée, en attente)</li>
          <li>Annonces d'emploi publiées par les Entreprises</li>
          <li>Messages échangés via la messagerie interne (candidatures, réservations, support)</li>
          <li>Réservations de formation et leur statut (en attente, confirmée, annulée)</li>
          <li>
            Scans de QR code : Entreprise ayant scanné, Candidat scanné et date (accès au profil pendant 24 heures)
          </li>
          <li>Offres de recrutement de Formateurs et candidatures à ces offres</li>
          <li>Contrats de travail générés et signés</li>
          <li>Historique de notifications reçues</li>
          <li>Tokens de session (JWT, conservés en stockage sécurisé sur l'appareil)</li>
          <li>Token de notification push (Expo, via Apple APNs ou Google FCM)</li>
          <li>Logs d'activité techniques (horodatage, type d'action)</li>
          <li>
            Données de paiement des Entreprises et Centres : référence de transaction Stripe, statut d'abonnement
            (aucune donnée bancaire brute stockée par WeSafe). Les formations sont payées directement au Centre : WeSafe
            ne traite aucune donnée de paiement des Candidats.
          </li>
        </ul>
      </section>

      {/* ── 3 ── */}
      <section id="s3">
        <SectionTitle>3. Données particulièrement sensibles</SectionTitle>
        <CardRgpd>
          <strong>Pourquoi collectons-nous des données sensibles ?</strong>
          <br />
          La sécurité privée est un secteur <strong>fortement réglementé</strong> en France par le Code de la sécurité
          intérieure (CSI) et le CNAPS. Les obligations légales imposées aux employeurs et aux agents justifient la
          collecte de certaines données qui seraient, dans un autre contexte, excessives.
        </CardRgpd>

        <SubTitle>3.1 Numéro de Sécurité Sociale (NIR)</SubTitle>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          Le NIR (numéro à 15 chiffres) est collecté auprès des Candidats pour les finalités suivantes, toutes fondées
          sur une obligation légale :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Établissement des contrats de travail (mentions obligatoires)</li>
          <li>Transmission de la Déclaration Sociale Nominative (DSN) par les Entreprises</li>
          <li>Vérification de l'identité du Candidat dans le cadre du processus de recrutement réglementé</li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Base légale : <strong>Article 87 de la loi Informatique et Libertés modifiée</strong> — traitement nécessaire
          au respect d'une obligation légale incombant au responsable de traitement en matière de droit du travail et de
          sécurité sociale. Le NIR est conservé séparément du profil, dans une table à laquelle seuls le Candidat et les
          agents habilités de WeSafe ont accès. Il n'est jamais affiché sur le profil : une Entreprise ne le reçoit
          qu'au sein du contrat de travail établi avec le Candidat à la suite d'une candidature.
        </p>

        <SubTitle>3.2 Documents d'identité (CNI, passeport)</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Collectés sur le fondement de l'
          <strong>article L. 8221-5 du Code du travail</strong> (obligation de vérification du droit au travail en
          France). Les images sont stockées dans un espace privé, consultables uniquement par l'équipe WeSafe pour la
          vérification manuelle. Les Entreprises et les Centres en relation avec le Candidat ne voient que le statut de
          vérification, jamais les images.
        </p>

        <SubTitle>3.3 Carte vitale / attestation de sécurité sociale</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Collectée pour vérifier l'affiliation du Candidat à la sécurité sociale française, condition préalable à
          l'établissement d'un contrat de travail déclaré. Base légale : <strong>Article 9.2.b du RGPD</strong>{" "}
          (obligations en matière de droit du travail et de sécurité sociale).
        </p>

        <SubTitle>3.4 Données physiques (taille, poids)</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Collectées conformément aux conditions d'aptitude physique définies par les textes réglementaires du secteur
          de la sécurité privée pour certains postes (APS, cynophile, protection rapprochée). Ces données ne font
          l'objet d'aucun traitement automatisé à des fins de sélection ou de discrimination.
        </p>

        <SubTitle>3.5 Signatures manuscrites numérisées</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les signatures sont collectées exclusivement pour permettre la <strong>signature électronique avancée</strong>{" "}
          des contrats de travail (Règlement eIDAS, UE n° 910/2014). Elles ne sont pas traitées à des fins
          d'identification biométrique et ne sont pas comparées à d'autres signatures.
        </p>
      </section>

      {/* ── 4 ── */}
      <section id="s4">
        <SectionTitle>4. Pourquoi utilisons-nous vos données ? (Finalités et bases légales)</SectionTitle>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Finalité", "Base légale RGPD", "Profil"].map((h) => (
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
                {
                  fin: "Créer et gérer votre compte",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["both"],
                },
                {
                  fin: "Afficher votre profil aux Entreprises et Centres de formation en relation avec vous",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["cand"],
                },
                {
                  fin: "Publier une page de profil public sans coordonnées (sur option)",
                  base: "Art. 6.1.a – Consentement",
                  users: ["cand"],
                },
                {
                  fin: "Publier des formations, gérer les réservations et les rappels de session",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["cand", "centre"],
                },
                {
                  fin: "Vérifier les Formateurs et les rattacher à des Centres",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["cand", "centre"],
                },
                {
                  fin: "Alertes de recyclage quand une carte ou un certificat arrive à échéance (sur option)",
                  base: "Art. 6.1.a – Consentement",
                  users: ["cand"],
                },
                {
                  fin: "Permettre les candidatures et le recrutement",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["both"],
                },
                {
                  fin: "Vérifier les documents professionnels et d'identité",
                  base: "Art. 6.1.c – Obligation légale",
                  users: ["both"],
                },
                {
                  fin: "Générer et signer des contrats de travail",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["both"],
                },
                {
                  fin: "Assurer la messagerie entre Candidats et Entreprises",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["both"],
                },
                {
                  fin: "Envoyer des notifications en temps réel",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["both"],
                },
                {
                  fin: "Gérer les abonnements et les paiements",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["pro", "centre"],
                },
                {
                  fin: "Émettre des factures et respecter les obligations comptables",
                  base: "Art. 6.1.c – Obligation légale",
                  users: ["pro", "centre"],
                },
                {
                  fin: "Prévenir la fraude et sécuriser la Plateforme",
                  base: "Art. 6.1.f – Intérêt légitime",
                  users: ["both"],
                },
                {
                  fin: "Fournir des statistiques anonymisées aux Entreprises et aux Centres",
                  base: "Art. 6.1.b – Exécution du contrat",
                  users: ["pro", "centre"],
                },
                {
                  fin: "Améliorer la Plateforme (analytics internes anonymisés)",
                  base: "Art. 6.1.f – Intérêt légitime",
                  users: ["both"],
                },
                {
                  fin: "Traitement du NIR pour les contrats et la DSN",
                  base: "Art. 87 LIL – Obligation légale spécifique",
                  users: ["cand"],
                },
                {
                  fin: "Répondre aux demandes d'exercice des droits RGPD",
                  base: "Art. 6.1.c – Obligation légale",
                  users: ["both"],
                },
              ].map((row) => (
                <tr key={row.fin} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.fin}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.base}</td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex flex-wrap gap-1">
                      {(row.users.includes("both") || row.users.includes("cand")) && <BadgeCandidat />}
                      {(row.users.includes("both") || row.users.includes("pro")) && <BadgePro />}
                      {row.users.includes("centre") && <BadgeCentre />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CardInfo>
          <strong>Pas de décision automatisée :</strong> WeSafe n'utilise aucun système de scoring automatique, de
          profilage ou de décision entièrement automatisée impactant les utilisateurs au sens de l'article 22 du RGPD.
          Toutes les décisions de sélection de candidats restent à la discrétion des Entreprises.
        </CardInfo>
      </section>

      {/* ── 5 ── */}
      <section id="s5">
        <SectionTitle>5. Combien de temps conservons-nous vos données ?</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Vos données sont conservées uniquement le temps nécessaire aux finalités pour lesquelles elles ont été
          collectées, dans le respect des durées légales minimales obligatoires.
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {[
                  "Catégorie de données",
                  "Durée de conservation active",
                  "Durée d'archivage intermédiaire",
                  "Référence légale",
                ].map((h) => (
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
                  "Données de compte (email, profil)",
                  "Durée de la relation contractuelle",
                  "3 ans après clôture du compte",
                  "Art. 2224 C. civil",
                ],
                [
                  "Documents d'identité (CNI, passeport)",
                  "Durée de la vérification (max. 6 mois)",
                  "1 an après fin de la relation",
                  "Art. L. 8221-5 C. trav.",
                ],
                [
                  "Numéro de sécurité sociale (NIR)",
                  "Durée de la relation contractuelle",
                  "5 ans après fin de relation",
                  "Prescription sociale (art. L. 244-3 CSS)",
                ],
                [
                  "Carte vitale / attestation SS",
                  "Durée de la vérification",
                  "1 an après fin de la relation",
                  "Obligation art. 9.2.b RGPD",
                ],
                [
                  "Cartes CNAPS, diplômes SSIAP",
                  "Durée de validité du document",
                  "1 an après expiration",
                  "Réglementation CSI / CNAPS",
                ],
                [
                  "Documents des Centres et des Formateurs",
                  "Durée de validité du document",
                  "1 an après expiration",
                  "Vérification des formations",
                ],
                [
                  "Réservations de formation et messages associés",
                  "Durée de la relation contractuelle",
                  "3 ans après la session",
                  "Prescription de droit commun",
                ],
                [
                  "Scans de QR code",
                  "24 heures (accès au profil)",
                  "12 mois (prévention des abus)",
                  "Intérêt légitime",
                ],
                [
                  "Signature numérisée",
                  "Durée de la relation contractuelle",
                  "5 ans après fin de relation",
                  "Conservation des contrats",
                ],
                [
                  "Contrats de travail signés",
                  "Durée de la relation contractuelle",
                  "5 ans après fin du contrat",
                  "Art. L. 3243-4 C. trav.",
                ],
                [
                  "Données de paiement (référence Stripe)",
                  "Durée de l'abonnement",
                  "5 ans après la transaction",
                  "Art. L. 110-4 C. com.",
                ],
                ["Factures émises", "Active", "10 ans (art. L. 123-22 C. com.)", "Obligation comptable"],
                ["Messages de la messagerie", "Active", "3 ans à compter de l'envoi", "Prescription de droit commun"],
                ["Logs techniques et de sécurité", "Active", "12 mois", "Recommandation CNIL"],
                [
                  "Tokens de session (appareil)",
                  "Durée de la session active",
                  "Supprimés à la déconnexion",
                  "Sécurité du service",
                ],
              ].map(([cat, active, archive, ref]) => (
                <tr key={cat} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top text-foreground/75">{cat}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{active}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{archive}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{ref}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Au-delà de la durée d'archivage intermédiaire, vos données sont{" "}
          <strong>définitivement supprimées ou anonymisées</strong> de manière irréversible.
        </p>
      </section>

      {/* ── 6 ── */}
      <section id="s6">
        <SectionTitle>6. Avec qui partageons-nous vos données ?</SectionTitle>

        <SubTitle>6.1 Entre utilisateurs de la Plateforme</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le profil d'un Candidat n'est pas public par défaut. Il n'est consultable que par les personnes en relation
          avec lui, selon des règles appliquées directement par la base de données :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            une Entreprise à laquelle il a postulé, avec laquelle il a un contrat, qui l'a ajouté à son répertoire ou
            qui a scanné son QR code depuis moins de 24 heures ;
          </li>
          <li>
            un Centre de formation auprès duquel il a réservé une session, auquel il est rattaché ou invité comme
            Formateur, ou dont il a postulé à une offre de Formateur ;
          </li>
          <li>les agents habilités de l'équipe WeSafe.</li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Ces personnes voient le profil professionnel (identité, coordonnées, métiers, expériences, statut de
          vérification des documents). Elles ne voient <strong>jamais</strong> : le NIR, les photos de pièce d'identité
          ou de carte vitale. Le NIR n'est transmis à l'Entreprise qu'au sein du contrat de travail établi avec elle.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Si le Candidat active le profil public (Paramètres &gt; Confidentialité), une page de présentation sans
          coordonnées ni documents devient visible de tous. Pour les alertes de recyclage, c'est WeSafe qui informe les
          Candidats : les Centres de formation ne reçoivent jamais la liste des Candidats concernés.
        </p>

        <SubTitle>6.2 Sous-traitants techniques</SubTitle>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Partenaire", "Rôle", "Données transmises", "Localisation", "Garanties"].map((h) => (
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
                {
                  name: "Supabase, Inc.",
                  role: "Base de données, authentification, stockage de fichiers",
                  data: "Toutes les données utilisateurs, documents, messages, contrats",
                  loc: "🇩🇪 Allemagne (EU West)",
                  garanties: "DPA signé, RGPD-compliant, clauses contractuelles types CE",
                },
                {
                  name: "Vercel Inc.",
                  role: "Hébergement du site internet",
                  data: "Adresse IP, données techniques de connexion, requêtes envoyées au site",
                  loc: "🇪🇺 UE + 🇺🇸 USA",
                  garanties: "Clauses contractuelles types CE, Data Privacy Framework",
                },
                {
                  name: "Stripe, Inc.",
                  role: "Traitement des paiements",
                  data: "Email, nom, référence de transaction (aucune donnée bancaire brute)",
                  loc: "🇪🇺 UE + 🇺🇸 USA",
                  garanties: "PCI-DSS niveau 1, clauses contractuelles types CE",
                },
                {
                  name: "Resend, Inc.",
                  role: "Envoi des e-mails transactionnels",
                  data: "Adresse e-mail, prénom, contenu des e-mails (codes, notifications)",
                  loc: "🇺🇸 USA",
                  garanties: "Clauses contractuelles types CE",
                },
                {
                  name: "650 Industries, Inc. (Expo)",
                  role: "Acheminement des notifications push",
                  data: "Token de notification, contenu de la notification",
                  loc: "🇺🇸 USA",
                  garanties: "Clauses contractuelles types CE",
                },
                {
                  name: "Apple Inc. (APNs) / Google LLC (FCM)",
                  role: "Notifications push (iOS / Android)",
                  data: "Token d'appareil, contenu de la notification",
                  loc: "🇪🇺 UE + 🇺🇸 USA",
                  garanties: "Clauses contractuelles types CE, Data Privacy Framework",
                },
                {
                  name: "geo.api.gouv.fr / api-adresse.data.gouv.fr",
                  role: "Autocomplétion des communes et des adresses",
                  data: "Code postal ou début d'adresse saisi",
                  loc: "🇫🇷 France",
                  garanties: "API publiques de l'État français",
                },
                {
                  name: "restcountries.com",
                  role: "Sélection de nationalité",
                  data: "Aucune donnée personnelle transmise",
                  loc: "Externe",
                  garanties: "API publique",
                },
              ].map((row) => (
                <tr key={row.name} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top font-medium text-foreground">{row.name}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.role}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.data}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.loc}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.garanties}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Tous nos sous-traitants sont sélectionnés pour leur conformité au RGPD et font l'objet d'un contrat de
          traitement des données (DPA) en bonne et due forme.
        </p>

        <SubTitle>6.3 Autorités compétentes</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe peut être amené à communiquer des données personnelles à des autorités judiciaires, administratives ou
          réglementaires (CNAPS, PHAROS, CNIL, tribunaux) sur réquisition légale ou en cas de fraude documentaire grave.
          Cette communication est limitée au strict nécessaire.
        </p>

        <SubTitle>6.4 Ce que nous ne faisons jamais</SubTitle>
        <CardGreen>
          WeSafe <strong>ne vend jamais vos données personnelles</strong> à des tiers. Nous ne faisons aucune publicité
          ciblée basée sur le contenu de vos profils ou de vos messages. Vos données ne sont pas utilisées à des fins de
          démarchage commercial sans votre consentement explicite.
        </CardGreen>
      </section>

      {/* ── 7 ── */}
      <section id="s7">
        <SectionTitle>7. Transferts de données hors Union Européenne</SectionTitle>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          Certains de nos sous-traitants sont établis ou hébergent des données aux États-Unis (Vercel, Stripe, Resend,
          Expo, Apple, Google). Ces transferts hors de l'Espace Économique Européen sont encadrés par les garanties
          suivantes :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Clauses contractuelles types (CCT)</strong> adoptées par la Commission européenne en vertu de
            l'article 46.2.c du RGPD — applicables à Vercel, Stripe, Resend, Expo, Apple et Google
          </li>
          <li>
            <strong>Data Privacy Framework UE-USA</strong> (décision d'adéquation de la Commission du 10 juillet 2023)
            pour les entités américaines certifiées sous ce cadre
          </li>
          <li>
            <strong>Hébergement EU (Allemagne)</strong> pour Supabase : les données sont physiquement stockées en Europe
            sans transfert transatlantique des données sensibles
          </li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Vous pouvez obtenir une copie des garanties mises en place en contactant :{" "}
          <a href="mailto:dpo@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            dpo@wesafeapp.fr
          </a>
        </p>
      </section>

      {/* ── 8 ── */}
      <section id="s8">
        <SectionTitle>8. Comment protégeons-nous vos données ?</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          La protection de vos données est une priorité absolue, particulièrement compte tenu de la nature sensible de
          certaines informations collectées. Nous mettons en œuvre les mesures suivantes :
        </p>

        <SubTitle>8.1 Mesures techniques</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Chiffrement en transit :</strong> toutes les communications entre l'application et nos serveurs
            utilisent le protocole TLS 1.3
          </li>
          <li>
            <strong>Chiffrement au repos :</strong> les données sont chiffrées avec AES-256 dans la base Supabase
          </li>
          <li>
            <strong>Stockage sécurisé sur l'appareil :</strong> les tokens d'authentification sont conservés dans{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">expo-secure-store</code> (enclave sécurisée iOS /
            Android Keystore)
          </li>
          <li>
            <strong>Contrôle d'accès granulaire :</strong> Row Level Security (RLS) Supabase — chaque utilisateur
            n'accède qu'à ses propres données et à celles des personnes avec qui il est en relation (voir section 6.1) ;
            hors profil public activé par le Candidat, aucune donnée de profil n'est lisible sans être connecté
          </li>
          <li>
            <strong>Stockage privé :</strong> les documents (identité, sécurité sociale, CNAPS, K-bis), signatures,
            tampons et contrats sont dans des espaces de stockage privés, sans lien public ; ils ne s'affichent qu'au
            moyen de liens temporaires délivrés aux seules personnes autorisées
          </li>
          <li>
            <strong>NIR isolé :</strong> le numéro de sécurité sociale est conservé dans une table séparée, accessible
            au seul titulaire et aux agents habilités de WeSafe
          </li>
          <li>
            <strong>Hachage des mots de passe :</strong> algorithme bcrypt via Supabase Auth — les mots de passe en
            clair ne sont jamais stockés
          </li>
          <li>
            <strong>Authentification forte :</strong> code à usage unique envoyé par e-mail, requis pour la signature
            des contrats
          </li>
        </ul>

        <SubTitle>8.2 Mesures organisationnelles</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Accès aux données sensibles strictement limité aux agents habilités de l'équipe WeSafe</li>
          <li>Formation du personnel aux bonnes pratiques de sécurité et de protection des données</li>
          <li>
            Procédure de gestion des violations de données personnelles (notification CNIL sous 72h conformément à
            l'article 33 du RGPD)
          </li>
          <li>Revue périodique des accès et des politiques de sécurité</li>
        </ul>

        <CardWarn>
          <strong>En cas de violation de données :</strong> si nous détectons une violation susceptible d'engendrer un
          risque pour vos droits et libertés, nous vous en informerons directement dans les meilleurs délais,
          conformément à l'article 34 du RGPD.
        </CardWarn>
      </section>

      {/* ── 9 ── */}
      <section id="s9">
        <SectionTitle>9. Vos droits sur vos données</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le RGPD vous confère un ensemble de droits sur vos données personnelles. Voici comment les exercer
          concrètement avec WeSafe :
        </p>

        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Droit", "Ce que vous pouvez faire", "Délai de réponse"].map((h) => (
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
                ["📋 Accès", "Obtenir une copie de toutes vos données personnelles détenues par WeSafe"],
                ["✏️ Rectification", "Corriger des données inexactes depuis votre profil ou par demande écrite"],
                [
                  "🗑️ Effacement",
                  "Demander la suppression de vos données (sous réserve des obligations légales de conservation)",
                ],
                ["📦 Portabilité", "Recevoir vos données dans un format structuré, lisible par machine (JSON/CSV)"],
                [
                  "🚫 Opposition",
                  "Vous opposer aux traitements fondés sur l'intérêt légitime (analytics, prévention fraude)",
                ],
                ["⏸️ Limitation", "Demander la suspension temporaire d'un traitement contesté"],
                [
                  "🤖 Anti-automatisation",
                  "Ne pas faire l'objet d'une décision basée exclusivement sur un traitement automatisé",
                ],
                [
                  "↩️ Retrait du consentement",
                  "Retirer votre consentement à tout moment pour les traitements qui le requièrent (ex : photo de profil)",
                ],
              ].map(([droit, desc], i) => (
                <tr key={droit} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top">
                    <RightBadge>{droit}</RightBadge>
                  </td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{desc}</td>
                  {i === 0 && (
                    <td rowSpan={8} className="py-3 pr-4 text-center align-middle font-semibold text-primary">
                      1 mois
                      <br />
                      <span className="font-normal text-foreground/75 text-xs">(+ 2 mois si complexité)</span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SubTitle>Comment exercer vos droits ?</SubTitle>
        <ol className="mb-4 list-decimal space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/60">
          <li>
            <strong>Via l'application ou le site :</strong> certains droits (rectification, suppression du compte) sont
            directement accessibles dans Paramètres de l'application ou sur la page{" "}
            <Link href="/supprimer-mon-compte" className="text-primary underline-offset-2 hover:underline">
              Supprimer mon compte
            </Link>
            . Les alertes de recyclage et le profil public se désactivent à tout moment dans les Paramètres.
          </li>
          <li>
            <strong>Par email :</strong>{" "}
            <a href="mailto:dpo@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
              dpo@wesafeapp.fr
            </a>{" "}
            — en précisant votre demande et en joignant une copie de votre pièce d'identité.
          </li>
          <li>
            <strong>Par courrier :</strong> AIZEN SECURITY — 94 Avenue Paul Vaillant Couturier, 94400 Vitry-sur-Seine —
            courrier recommandé avec accusé de réception.
          </li>
        </ol>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          Si vous estimez que vos droits n'ont pas été respectés, vous pouvez saisir la{" "}
          <strong>Commission Nationale de l'Informatique et des Libertés (CNIL)</strong> :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            En ligne :{" "}
            <a
              href="https://www.cnil.fr/fr/plaintes"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              www.cnil.fr/fr/plaintes
            </a>
          </li>
          <li>Par courrier : CNIL — 3 Place de Fontenoy, TSA 80715, 75334 Paris Cedex 07</li>
        </ul>
      </section>

      {/* ── 10 ── */}
      <section id="s10">
        <SectionTitle>10. Cookies et stockage local</SectionTitle>

        <SubTitle>10.1 Application mobile</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          L'application mobile WeSafe n'utilise pas de cookies. Elle recourt aux mécanismes de stockage natifs suivants,
          exclusivement à des fins techniques :
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <thead>
              <tr>
                {["Mécanisme", "Données stockées", "Finalité", "Durée"].map((h) => (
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
                {
                  mec: "expo-secure-store\n(enclave sécurisée)",
                  data: "Token JWT de session",
                  fin: "Maintien de la session d'authentification",
                  dur: "Durée de la session active",
                },
                {
                  mec: "AsyncStorage",
                  data: "Préférences locales (thème, langue)",
                  fin: "Personnalisation de l'interface",
                  dur: "Jusqu'à suppression manuelle",
                },
              ].map((row) => (
                <tr key={row.mec} className="border-foreground/10 border-b last:border-0">
                  <td className="py-3 pr-4 align-top">
                    <code className="block whitespace-pre-line rounded bg-muted px-1 py-0.5 text-xs">{row.mec}</code>
                  </td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.data}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.fin}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{row.dur}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SubTitle>10.2 Site internet</SubTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le site internet de WeSafe utilise uniquement des cookies et un stockage local{" "}
          <strong>strictement nécessaires</strong> à son fonctionnement (session de connexion, type de compte,
          préférence d'affichage). Il ne dépose aucun cookie de mesure d'audience, publicitaire ou de traçage tiers,
          conformément aux recommandations de la CNIL (délibération n° 2020-091 du 17 septembre 2020).
        </p>
        <CardInfo>
          Ces cookies étant exemptés de consentement, aucun bandeau cookies n'est affiché. Si des cookies soumis à
          consentement étaient ajoutés, un bandeau vous permettrait de les accepter ou de les refuser.
        </CardInfo>
      </section>

      {/* ── 11 ── */}
      <section id="s11">
        <SectionTitle>11. Protection des mineurs</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe est une plateforme destinée aux professionnels. L'accès est réservé aux personnes majeures (18 ans
          révolus). Nous ne collectons pas sciemment de données personnelles concernant des mineurs.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Si vous êtes parent ou tuteur et pensez qu'un mineur a créé un compte sur la Plateforme, contactez-nous
          immédiatement à{" "}
          <a href="mailto:dpo@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            dpo@wesafeapp.fr
          </a>{" "}
          afin que nous procédions à la suppression du compte et des données associées.
        </p>
      </section>

      {/* ── 12 ── */}
      <section id="s12">
        <SectionTitle>12. Notifications push</SectionTitle>
        <p className="mb-3 text-foreground/80 leading-[1.7]">
          L'application WeSafe peut vous envoyer des notifications push sur votre appareil. Ces notifications sont
          utilisées pour vous informer de :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Nouvelles candidatures reçues et suivi des candidatures</li>
          <li>Contrats à signer ou signés</li>
          <li>Statuts de vérification de vos documents</li>
          <li>Nouveaux messages reçus</li>
          <li>Réservations de formation (demandes, confirmations, rappels J-7 et J-1)</li>
          <li>Invitations et offres de Formateur</li>
          <li>Alertes de recyclage, si vous les avez activées</li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les notifications push nécessitent l'enregistrement d'un <strong>token d'appareil</strong> auprès du service
          de notifications d'Expo, qui transmet les notifications via Apple APNs (iOS) ou Google FCM (Android). Ce token
          est un identifiant technique de l'appareil, rattaché à votre compte pour vous adresser vos notifications.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Vous pouvez <strong>désactiver les notifications push</strong> à tout moment depuis les paramètres de votre
          appareil (iOS : Réglages → WeSafe → Notifications ; Android : Paramètres → Applications → WeSafe →
          Notifications) sans impact sur le fonctionnement général de l'application.
        </p>
      </section>

      {/* ── 13 ── */}
      <section id="s13">
        <SectionTitle>13. Modifications de la politique de confidentialité</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe se réserve le droit de modifier la présente politique à tout moment pour refléter des changements
          réglementaires, techniques ou liés à nos pratiques. La date de dernière mise à jour est indiquée en haut de
          cette page.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          En cas de modification substantielle (nouvelle catégorie de données, nouvelle finalité, nouveau
          sous-traitant), vous serez notifié par email et par notification in-app au moins{" "}
          <strong>30 jours avant</strong> l'entrée en vigueur des changements.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Nous vous encourageons à consulter régulièrement cette page. La version précédente de la politique est
          disponible sur demande à{" "}
          <a href="mailto:dpo@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            dpo@wesafeapp.fr
          </a>
          .
        </p>
      </section>

      {/* ── 14 ── */}
      <section id="s14">
        <SectionTitle>14. Contact données personnelles</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Pour toute question relative à la présente politique ou à l'exercice de vos droits, vous pouvez contacter le
          responsable des données personnelles d'AIZEN SECURITY :
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <tbody>
              {[
                [
                  "Email",
                  <a
                    key="email"
                    href="mailto:dpo@wesafeapp.fr"
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    dpo@wesafeapp.fr
                  </a>,
                ],
                ["Adresse postale", "AIZEN SECURITY — 94 Avenue Paul Vaillant Couturier, 94400 Vitry-sur-Seine"],
              ].map(([label, value]) => (
                <tr key={label} className="border-foreground/10 border-b last:border-0">
                  <td className="w-40 py-3 pr-4 align-top font-medium text-foreground">{label}</td>
                  <td className="py-3 pr-4 align-top text-foreground/75">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Nous nous engageons à répondre à toute demande dans un délai maximum d'<strong>un mois</strong> à compter de
          sa réception. Ce délai peut être porté à trois mois pour les demandes complexes ou nombreuses, auquel cas vous
          serez informé dans le premier mois.
        </p>
        <CardGreen>
          <strong>Autorité de contrôle :</strong> Vous avez le droit d'introduire une réclamation auprès de la CNIL (
          <a
            href="https://www.cnil.fr"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-2 hover:underline"
          >
            www.cnil.fr
          </a>
          ) si vous estimez que le traitement de vos données personnelles n'est pas conforme au RGPD, sans préjudice de
          tout autre recours administratif ou juridictionnel.
        </CardGreen>
      </section>
    </LegalPage>
  );
}
