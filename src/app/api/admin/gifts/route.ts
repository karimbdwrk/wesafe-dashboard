import { NextResponse } from "next/server";

import { isDemoId } from "@/lib/demo";
import { isCenterPlanKey } from "@/lib/stripe/center-billing";
import {
  centerSubscriptionState,
  companySubscriptionState,
  GiftError,
  giftCenterMonths,
  giftCompanyMonths,
} from "@/lib/stripe/gifts";
import { forbidUnlessAdminCan, getRequestUser } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Gestes commerciaux (droit « gifts » : super admin, ou admin à qui il a été donné).
 *   GET  ?type=company|center&id=…  → abonnement Stripe en cours + offres publiées (entreprise)
 *   POST { action: "months", type, id, plan, months }  → mois d'abonnement offerts (via Stripe, voir lib/stripe/gifts)
 *   POST { action: "credits", id, amount, reason, expiresAt? } → lot « offert » du registre des crédits
 *   POST { action: "sponsorship", id, jobId, duration } → offre sponsorisée (1w | 2w | 1m), prolonge un sponsoring en cours
 *   POST { action: "lastminute", id, jobId }            → badge Last Minute posé sur l'offre
 * Chaque cadeau est journalisé à 0 € (Finance l'affiche sans le compter dans les revenus).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTHS = [1, 2, 3, 6, 12];
const DURATIONS: Record<string, { days?: number; months?: number; label: string }> = {
  "1w": { days: 7, label: "1 semaine" },
  "2w": { days: 14, label: "2 semaines" },
  "1m": { months: 1, label: "1 mois" },
};

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function logCompanyGift(companyId: string, description: string, credits = 0) {
  const { error } = await supabaseAdmin.from("transactions").insert({
    company_id: companyId,
    amount: 0,
    currency: "EUR",
    transaction_type: "gift",
    credits_added: credits,
    credits_deducted: 0,
    description,
    event_type: "gift",
  });
  if (error) console.error("[gifts] journal entreprise:", error);
}

async function publishedJob(companyId: string, jobId: unknown) {
  if (typeof jobId !== "string" || !UUID.test(jobId)) return null;
  const { data } = await supabaseAdmin
    .from("jobs")
    .select("id, title, status, isLastMinute, sponsorship_date")
    .eq("id", jobId)
    .eq("company_id", companyId)
    .maybeSingle();
  return data?.status === "published" ? data : null;
}

export async function GET(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "gifts", "update");
  if (denied) return denied;
  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const id = url.searchParams.get("id") ?? "";
  if (!UUID.test(id) || (type !== "company" && type !== "center")) return fail("Requête invalide.");

  try {
    if (type === "center") return NextResponse.json({ subscription: await centerSubscriptionState(id) });
    const [subscription, { data: jobs }] = await Promise.all([
      companySubscriptionState(id),
      supabaseAdmin
        .from("jobs")
        .select("id, title, city, isLastMinute, sponsorship_date")
        .eq("company_id", id)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    return NextResponse.json({ subscription, jobs: jobs ?? [] });
  } catch (err) {
    if (err instanceof GiftError) return fail(err.message, 404);
    console.error("[gifts] lecture:", err);
    return fail("Lecture de l'abonnement Stripe impossible.", 500);
  }
}

export async function POST(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "gifts", "update");
  if (denied) return denied;
  const admin = await getRequestUser(req);
  const by = admin?.email ? ` par ${admin.email}` : "";

  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!UUID.test(id)) return fail("Requête invalide.");
  if (isDemoId(id)) return fail("Compte de démonstration : rien à offrir.", 403);

  try {
    switch (body?.action) {
      case "months": {
        const months = Number(body.months);
        if (!MONTHS.includes(months)) return fail("Durée invalide.");
        if (body.type === "center") {
          if (!isCenterPlanKey(body.plan)) return fail("Offre invalide.");
          const result = await giftCenterMonths(id, body.plan, months);
          const { error } = await supabaseAdmin.from("training_center_transactions").insert({
            center_id: id,
            amount: 0,
            currency: "EUR",
            plan: body.plan,
            billing_cycle: "monthly",
            description: `Offert : ${result.label}${by}`,
          });
          if (error) console.error("[gifts] journal centre:", error);
          return NextResponse.json({ ok: true, label: result.label, subscription: result.state });
        }
        if (body.plan !== "standard_plus" && body.plan !== "premium") return fail("Formule invalide.");
        const result = await giftCompanyMonths(id, body.plan, months);
        await logCompanyGift(id, `Offert : ${result.label}${by}`);
        const { data: company } = await supabaseAdmin
          .from("companies")
          .select("subscription_status")
          .eq("id", id)
          .maybeSingle();
        return NextResponse.json({
          ok: true,
          label: result.label,
          subscription: result.state,
          subscription_status: company?.subscription_status ?? body.plan,
        });
      }

      case "credits": {
        // Lot « offert » du registre des crédits (migration 20270205090000_credit_ledger de l'app) :
        // motif obligatoire, expiration facultative, notification « WeSafe vous offre… » à l'entreprise
        const amount = Number(body.amount);
        if (!Number.isInteger(amount) || amount < 1 || amount > 100)
          return fail("Nombre de crédits invalide (1 à 100).");
        const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
        if (!reason) return fail("Le motif est obligatoire.");
        const expiresAt = typeof body.expiresAt === "string" && body.expiresAt ? new Date(body.expiresAt) : null;
        if (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()))
          return fail("La date d'expiration doit être dans le futur.");
        const { data: company } = await supabaseAdmin.from("companies").select("id").eq("id", id).maybeSingle();
        if (!company) return fail("Entreprise introuvable.", 404);
        const { error } = await supabaseAdmin.rpc("credit_grant", {
          p_company: id,
          p_source: "admin_grant",
          p_quantity: amount,
          p_expires_at: expiresAt?.toISOString() ?? null,
          p_reason: reason,
          p_created_by: admin?.id ?? null,
        });
        if (error) {
          console.error("[gifts] crédits:", error);
          return fail("Ajout des crédits impossible.", 500);
        }
        const { data: after } = await supabaseAdmin
          .from("companies")
          .select("last_minute_credits")
          .eq("id", id)
          .maybeSingle();
        const label = `${amount} crédit${amount > 1 ? "s" : ""} Last Minute`;
        await logCompanyGift(id, `Offert : ${label}${by}`, amount);
        return NextResponse.json({ ok: true, label, last_minute_credits: after?.last_minute_credits ?? null });
      }

      case "sponsorship": {
        const duration = DURATIONS[body.duration];
        if (!duration) return fail("Durée invalide.");
        const job = await publishedJob(id, body.jobId);
        if (!job) return fail("Offre introuvable ou non publiée.", 404);
        // Un sponsoring en cours est prolongé à partir de sa date de fin
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const current = job.sponsorship_date ? new Date(job.sponsorship_date) : null;
        const end = current && current > today ? current : today;
        if (duration.days) end.setDate(end.getDate() + duration.days);
        if (duration.months) end.setMonth(end.getMonth() + duration.months);
        const sponsorship_date = end.toISOString().split("T")[0];
        const { error } = await supabaseAdmin.from("jobs").update({ sponsorship_date }).eq("id", job.id);
        if (error) return fail("Sponsoring impossible.", 500);
        const label = `sponsoring ${duration.label} de « ${job.title} »`;
        await logCompanyGift(id, `Offert : ${label}${by}`);
        return NextResponse.json({ ok: true, label, sponsorship_date });
      }

      case "lastminute": {
        const job = await publishedJob(id, body.jobId);
        if (!job) return fail("Offre introuvable ou non publiée.", 404);
        if (job.isLastMinute) return fail("Cette offre est déjà en Last Minute.", 409);
        const { error } = await supabaseAdmin.from("jobs").update({ isLastMinute: true }).eq("id", job.id);
        if (error) return fail("Last Minute impossible.", 500);
        const label = `Last Minute sur « ${job.title} »`;
        await logCompanyGift(id, `Offert : ${label}${by}`);
        return NextResponse.json({ ok: true, label });
      }

      default:
        return fail("Action inconnue.");
    }
  } catch (err) {
    if (err instanceof GiftError) return fail(err.message, 409);
    const message = (err as { message?: string })?.message;
    console.error("[gifts]", err);
    return fail(message ? `Stripe : ${message}` : "Le cadeau n'a pas pu être appliqué.", 500);
  }
}
