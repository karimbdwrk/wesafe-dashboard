// Liens universels iOS : l'app WeSafe Recruitment ouvre les offres, les
// formations et les liens des emails (/go/…) du site (voir wesafe-app/app/+native-intent.tsx). Apple exige un
// JSON servi sans redirection, en application/json.
// APPLE_TEAM_ID : identifiant d'équipe Apple Developer (10 caractères).

const IOS_BUNDLE_ID = "com.aizensecu.wesafeapp";

export const dynamic = "force-static";

export function GET() {
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  if (!teamId) return new Response("Not found", { status: 404 });

  return Response.json({
    applinks: {
      details: [
        {
          appIDs: [`${teamId}.${IOS_BUNDLE_ID}`],
          components: [
            { "/": "/jobs/*", comment: "Offres d'emploi" },
            { "/": "/formations", comment: "Catalogue des formations" },
            { "/": "/formations/*", comment: "Fiches formation" },
            { "/": "/go/*", comment: "Liens des emails (candidature, documents, réservation…)" },
          ],
        },
      ],
    },
  });
}
