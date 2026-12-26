import { type NextRequest, NextResponse } from "next/server";

// Filtrage par rôle à partir du cookie user_role (posé à la connexion, voir
// src/lib/supabase/user-role.ts). Ce n'est qu'un aiguillage : les données
// restent protégées par la RLS Supabase et les guards des layouts.

// Routes accessibles aux entreprises uniquement
const COMPANY_ONLY_ROUTES = [
  "/dashboard/my-jobs",
  "/dashboard/analytics",
  "/dashboard/billing",
  "/dashboard/leads",
  "/dashboard/company",
  "/dashboard/contacts",
  "/dashboard/messagerie",
];

// Espace candidat (le guard du layout vérifie la ligne profiles)
const CANDIDATE_ROUTES = ["/dashboard/candidat"];

// Espace centre de formation. Un centre n'a accès qu'à ces routes.
const CENTER_ROUTES = ["/dashboard/centre", "/dashboard/abonnement-centre"];

// Pages ouvertes à tous les rôles (dont les centres) ; paiement : entreprises et centres
const SHARED_ROUTES = ["/dashboard/reglages", "/dashboard/paiement"];

const matches = (pathname: string, routes: string[]) =>
  routes.some((route) => pathname === route || pathname.startsWith(`${route}/`));

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const userRole = request.cookies.get("user_role")?.value;

  if (matches(pathname, SHARED_ROUTES)) return NextResponse.next();

  if (userRole === "center") {
    if (!matches(pathname, CENTER_ROUTES)) {
      return NextResponse.redirect(new URL("/dashboard/centre", request.url));
    }
    return NextResponse.next();
  }

  if (userRole && matches(pathname, CENTER_ROUTES)) {
    return NextResponse.redirect(new URL("/dashboard/default", request.url));
  }

  if (
    (userRole === "company" || userRole === "admin" || userRole === "super_admin") &&
    matches(pathname, CANDIDATE_ROUTES)
  ) {
    return NextResponse.redirect(new URL("/dashboard/default", request.url));
  }

  if (userRole && userRole !== "company" && matches(pathname, COMPANY_ONLY_ROUTES)) {
    return NextResponse.redirect(new URL("/dashboard/default", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
