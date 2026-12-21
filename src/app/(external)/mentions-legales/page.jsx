import Link from "next/link";

import { LegalPage, SectionTitle, SubTitle } from "@/components/legal/legal-page";
import { pageMetadata } from "@/lib/seo";

const TITLE = "Mentions légales";
const DESCRIPTION =
  "Mentions légales du site et de l'application WeSafe : éditeur, hébergement, propriété intellectuelle.";

export const metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: "/mentions-legales" });

const SECTIONS = [
  { id: "editeur", label: "1. Éditeur" },
  { id: "hebergement", label: "2. Hébergement" },
  { id: "responsable", label: "3. Responsable de publication" },
  { id: "propriete", label: "4. Propriété intellectuelle" },
  { id: "donnees", label: "5. Données personnelles" },
  { id: "cookies", label: "6. Cookies & stockage local" },
  { id: "liens", label: "7. Liens hypertextes" },
  { id: "cnaps", label: "8. Sécurité privée & CNAPS" },
  { id: "responsabilite", label: "9. Limitation de responsabilité" },
  { id: "droit", label: "10. Droit applicable" },
];

export default function MentionsLegalesPage() {
  return (
    <LegalPage
      path="/mentions-legales"
      title={<>Mentions légales</>}
      meta={
        <>
          Applicables au site internet et à l'application mobile{" "}
          <strong className="whitespace-nowrap font-medium text-foreground">WeSafe</strong> — Dernière mise à jour :{" "}
          <strong className="whitespace-nowrap font-medium text-foreground">21 décembre 2026</strong>
        </>
      }
      sections={SECTIONS}
    >
      {/* ── 1. Éditeur ── */}
      <section id="editeur">
        <SectionTitle>1. Éditeur</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Conformément aux dispositions de l'article 6-III-1 de la loi n° 2004-575 du 21 juin 2004 pour la Confiance
          dans l'Économie Numérique (LCEN), le présent site internet et l'application mobile <strong>WeSafe</strong>{" "}
          sont édités par :
        </p>
        <div className="-mx-6 my-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <table className="w-full border-collapse text-[0.875rem] leading-normal max-md:has-[th:nth-child(3)]:min-w-[34rem]">
            <tbody>
              {[
                ["Raison sociale", "AIZEN SECURITY"],
                ["Forme juridique", "SAS (Société par Actions Simplifiée)"],
                ["Capital social", "10 €"],
                ["Siège social", "94 Avenue Paul Vaillant Couturier, 94400 Vitry-sur-Seine"],
                ["SIRET", "984 566 083 00015"],
                ["RCS", "Créteil B 984 566 083"],
                ["N° TVA intracommunautaire", "FR52984566083"],
                [
                  "Téléphone",
                  <a key="tel" href="tel:+33756944060" className="text-primary underline-offset-2 hover:underline">
                    +33 7 56 94 40 60
                  </a>,
                ],
                [
                  "Adresse e-mail",
                  <a
                    key="em"
                    href="mailto:contact@wesafeapp.fr"
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    contact@wesafeapp.fr
                  </a>,
                ],
              ].map(([label, value]) => (
                <tr key={label} className="border-foreground/10 border-b last:border-0">
                  <td className="w-56 py-2.5 pr-4 align-top font-medium text-foreground">{label}</td>
                  <td className="py-2.5 text-foreground/75">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── 2. Hébergement ── */}
      <section id="hebergement">
        <SectionTitle>2. Hébergement</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le site, l'application mobile et les données associées sont hébergés par les prestataires suivants :
        </p>

        <SubTitle>Site internet</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Vercel Inc.</strong> – 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis
          </li>
          <li>
            Site web :{" "}
            <a
              href="https://vercel.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              vercel.com
            </a>
          </li>
        </ul>

        <SubTitle>Base de données, authentification et stockage de fichiers</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Supabase, Inc.</strong> – 970 Trestle Glen Rd, Oakland, CA 94610, États-Unis
          </li>
          <li>
            Site web :{" "}
            <a
              href="https://supabase.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              supabase.com
            </a>
          </li>
          <li>
            Les données des utilisateurs résidant dans l'EEE sont hébergées dans la région{" "}
            <strong>EU West (Frankfurt, Allemagne)</strong>, conformément au RGPD.
          </li>
          <li>Un contrat de traitement des données (DPA) est en vigueur entre la société éditrice et Supabase, Inc.</li>
        </ul>

        <SubTitle>Notifications push (Android)</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            <strong>Google Firebase (Google LLC)</strong> – 1600 Amphitheatre Parkway, Mountain View, CA 94043,
            États-Unis
          </li>
          <li>Utilisé uniquement pour l'envoi de notifications push sur les appareils Android.</li>
        </ul>
      </section>

      {/* ── 3. Responsable ── */}
      <section id="responsable">
        <SectionTitle>3. Responsable de la publication</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Le directeur de la publication du site et de l'application WeSafe est : <strong>Mohamed Hachani</strong>, en
          qualité de Président de la société AIZEN SECURITY.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Responsable technique : <strong>Karim BENBAKHTI</strong>.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Pour toute question ou réclamation concernant le contenu éditorial, vous pouvez le contacter à l'adresse :{" "}
          <a href="mailto:contact@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
            contact@wesafeapp.fr
          </a>
        </p>
      </section>

      {/* ── 4. Propriété intellectuelle ── */}
      <section id="propriete">
        <SectionTitle>4. Propriété intellectuelle</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          L'ensemble des éléments constitutifs du site internet et de l'application mobile WeSafe (marque, logo, textes,
          graphismes, interfaces, icônes, sons, vidéos, logiciels, base de données, code source) sont la propriété
          exclusive de AIZEN SECURITY ou font l'objet d'une autorisation expresse de leurs auteurs ou ayants droit.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Ces éléments sont protégés par les lois françaises et internationales relatives à la propriété intellectuelle
          et notamment par le Code de la propriété intellectuelle (CPI).
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Toute reproduction, représentation, modification, publication, transmission, dénaturation, adaptation ou
          exploitation, totale ou partielle, de ces éléments, par quelque procédé et sur quelque support que ce soit,
          sans l'autorisation écrite préalable de AIZEN SECURITY, est strictement interdite et constitue une contrefaçon
          sanctionnée par les articles L. 335-2 et suivants du CPI.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les contenus (textes, photos, CV, documents professionnels) déposés par les utilisateurs sur la plateforme
          restent la propriété exclusive de leurs auteurs. En les publiant sur WeSafe, l'utilisateur accorde à AIZEN
          SECURITY une licence non exclusive, mondiale et gratuite aux seules fins du fonctionnement du service.
        </p>
      </section>

      {/* ── 5. Données personnelles ── */}
      <section id="donnees">
        <SectionTitle>5. Protection des données personnelles</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          AIZEN SECURITY attache la plus grande importance à la protection des données personnelles de ses utilisateurs.
          Le traitement des données collectées via l'application et le site WeSafe est régi par le Règlement (UE)
          2016/679 du 27 avril 2016 (RGPD) ainsi que par la loi n° 78-17 du 6 janvier 1978 modifiée (loi Informatique et
          Libertés).
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les informations détaillées relatives aux traitements, aux bases légales, aux durées de conservation, aux
          droits des personnes et aux mesures de sécurité sont décrites dans les{" "}
          <Link
            href="/conditions-generales-d-utilisation#art9"
            className="text-primary underline-offset-2 hover:underline"
          >
            Conditions Générales d'Utilisation — Section 9
          </Link>
          .
        </p>

        <SubTitle>Contact données personnelles</SubTitle>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Responsable du traitement : AIZEN SECURITY</li>
          <li>
            Email :{" "}
            <a href="mailto:dpo@wesafeapp.fr" className="text-primary underline-offset-2 hover:underline">
              dpo@wesafeapp.fr
            </a>
          </li>
          <li>Adresse : 94 Avenue Paul Vaillant Couturier, 94400 Vitry-sur-Seine</li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Vous pouvez exercer vos droits (accès, rectification, effacement, opposition, portabilité, limitation) en
          écrivant à cette adresse ou par courrier recommandé au siège social. En cas de litige non résolu, vous avez le
          droit d'introduire une réclamation auprès de la <strong>CNIL</strong> :{" "}
          <a
            href="https://www.cnil.fr"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-2 hover:underline"
          >
            www.cnil.fr
          </a>{" "}
          — 3 Place de Fontenoy, TSA 80715, 75334 Paris Cedex 07.
        </p>
      </section>

      {/* ── 6. Cookies ── */}
      <section id="cookies">
        <SectionTitle>6. Cookies &amp; stockage local</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          <strong>Application mobile :</strong> WeSafe n'utilise pas de cookies au sens strict du terme. Des mécanismes
          de stockage local (<code className="rounded bg-muted px-1 text-sm">expo-secure-store</code>,{" "}
          <code className="rounded bg-muted px-1 text-sm">AsyncStorage</code>) sont utilisés sur l'appareil de
          l'utilisateur aux seules fins techniques nécessaires au fonctionnement de l'application (conservation de la
          session d'authentification).
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          <strong>Site internet :</strong> WeSafe peut utiliser des cookies strictement nécessaires à son fonctionnement
          (session, préférences d'affichage). Aucun cookie publicitaire ou de traçage tiers n'est déposé sans
          consentement préalable, conformément aux recommandations de la CNIL.
        </p>
      </section>

      {/* ── 7. Liens ── */}
      <section id="liens">
        <SectionTitle>7. Liens hypertextes</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          L'application et le site WeSafe peuvent contenir des liens vers des sites tiers (notamment{" "}
          <em>restcountries.com</em>, <em>geo.api.gouv.fr</em>
          ). Ces liens sont fournis à titre informatif uniquement. AIZEN SECURITY n'assume aucune responsabilité quant
          au contenu ou aux pratiques en matière de données personnelles de ces sites tiers.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Tout lien hypertexte pointant vers le site WeSafe doit faire l'objet d'une autorisation préalable écrite de
          AIZEN SECURITY.
        </p>
      </section>

      {/* ── 8. CNAPS ── */}
      <section id="cnaps">
        <SectionTitle>8. Secteur de la sécurité privée &amp; CNAPS</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          WeSafe est une plateforme numérique de mise en relation entre des professionnels de la sécurité privée et des
          entreprises du secteur. À ce titre :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>
            WeSafe <strong>n'est pas</strong> une entreprise de sécurité privée et ne dispose pas d'une autorisation
            d'exercice délivrée par le CNAPS (Conseil National des Activités Privées de Sécurité).
          </li>
          <li>
            WeSafe <strong>ne sélectionne pas</strong> les candidats pour le compte des entreprises : la décision de
            recrutement appartient exclusivement à l'entreprise utilisatrice.
          </li>
          <li>
            La vérification des cartes professionnelles CNAPS, diplômes (SSIAP, TFP APS, etc.) et autorisations
            réglementaires est effectuée à titre de service d'assistance documentaire et{" "}
            <strong>ne constitue pas</strong> une certification officielle par WeSafe.
          </li>
          <li>
            Les utilisateurs (candidats et entreprises) sont seuls responsables du respect de la réglementation
            applicable au secteur de la sécurité privée (livre VI du Code de la sécurité intérieure, arrêtés CNAPS).
          </li>
        </ul>
      </section>

      {/* ── 9. Responsabilité ── */}
      <section id="responsabilite">
        <SectionTitle>9. Limitation de responsabilité</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          AIZEN SECURITY s'efforce de maintenir l'application WeSafe accessible et fonctionnelle. Toutefois, la
          responsabilité de l'éditeur ne saurait être engagée en cas de :
        </p>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-foreground/80 leading-[1.65] marker:text-foreground/40">
          <li>Interruption ou indisponibilité du service pour maintenance ou cas de force majeure ;</li>
          <li>Perte ou altération de données résultant d'une défaillance technique ;</li>
          <li>Utilisation frauduleuse ou abusive de la plateforme par des tiers ;</li>
          <li>Inexactitude des informations ou documents fournis par les utilisateurs ;</li>
          <li>Préjudices indirects découlant de l'utilisation du service.</li>
        </ul>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les contrats de travail générés par l'application sont des modèles indicatifs. L'éditeur recommande aux
          utilisateurs de consulter un conseil juridique compétent avant toute signature.
        </p>
      </section>

      {/* ── 10. Droit applicable ── */}
      <section id="droit">
        <SectionTitle>10. Droit applicable et juridiction compétente</SectionTitle>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Les présentes mentions légales sont régies par le droit français. En cas de litige relatif à l'interprétation
          ou à l'exécution des présentes, et à défaut de résolution amiable, les parties se soumettent à la compétence
          exclusive des tribunaux de <strong>Créteil</strong>.
        </p>
        <p className="mb-4 text-foreground/80 leading-[1.7]">
          Pour les litiges avec des consommateurs (particuliers), la juridiction compétente sera déterminée conformément
          aux dispositions du Code de la consommation et, le cas échéant, du règlement (UE) n° 1215/2012 (Bruxelles I
          bis).
        </p>
      </section>
    </LegalPage>
  );
}
