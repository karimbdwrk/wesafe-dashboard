// App Links Android : l'app WeSafe Recruitment ouvre les offres et les
// formations du site (chemins déclarés dans wesafe-app/app.json > intentFilters).
// ANDROID_SHA256_CERT_FINGERPRINTS : empreintes SHA-256 des certificats de
// signature, séparées par des virgules (clé de signature Google Play + clé EAS).

const ANDROID_PACKAGE = "com.aizensecu.wesafe";

export const dynamic = "force-static";

export function GET() {
  const fingerprints = (process.env.ANDROID_SHA256_CERT_FINGERPRINTS ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter(Boolean);
  if (!fingerprints.length) return new Response("Not found", { status: 404 });

  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints },
    },
  ]);
}
