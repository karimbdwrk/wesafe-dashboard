// Migration 20270205090000_credit_ledger : registre des crédits Last Minute
// (scénarios 1 à 6 de la mission tarifs).
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { asUser, hasApp, startDb, type TestDb } from "./harness";

const MIGRATIONS = [
  "20270115090000_last_minute_rules.sql",
  "20270204090000_plan_limits.sql",
  "20270205090000_credit_ledger.sql",
];

let n = 0;
const uuid = (prefix: string) => `${prefix}${String(++n).padStart(8 - prefix.length, "0")}-0000-4000-8000-000000000000`;

const OLD = "aaaaaaaa-0000-4000-8000-000000000001"; // solde existant avant la migration
const SUPER = "eeeeeeee-0000-4000-8000-000000000001";
const LIMITED = "eeeeeeee-0000-4000-8000-000000000002"; // admin sans « Gestes commerciaux »
const GIFTER = "eeeeeeee-0000-4000-8000-000000000003"; // admin avec gifts/update

let db: TestDb;
let su: Client;

const BEFORE = `insert into public.companies (id, subscription_status, last_minute_credits) values ('${OLD}', 'standard', 4);`;

async function company(plan = "standard") {
  const id = uuid("c0");
  await su.query("insert into public.companies (id, subscription_status) values ($1, $2)", [id, plan]);
  return id;
}

const balance = async (id: string) =>
  (await su.query("select public.credit_balance($1) as b", [id])).rows[0].b as number;
const cache = async (id: string) =>
  (await su.query("select last_minute_credits as c from public.companies where id = $1", [id])).rows[0].c as number;

/** Période mensuelle relative à maintenant (en jours). */
const period = (startDays: number, endDays: number) => [
  new Date(Date.now() + startDays * 86400e3).toISOString(),
  new Date(Date.now() + endDays * 86400e3).toISOString(),
];

const grantMonthly = (id: string, [start, end]: string[]) =>
  su.query("select public.credit_grant_monthly_premium($1, $2, $3) as g", [id, start, end]).then((r) => r.rows[0].g);

const publishLastMinute = (c: Client, id: string, title = "Urgent") =>
  asUser(c, id, () =>
    c.query(`insert into public.jobs (company_id, title, status, "isLastMinute") values ($1, $2, 'published', true)`, [
      id,
      title,
    ]),
  );

describe.skipIf(!hasApp)("registre des crédits Last Minute", () => {
  beforeAll(async () => {
    db = await startDb(MIGRATIONS, { before: BEFORE });
    su = await db.connect();
    await su.query(
      `insert into public.admins (id, role, permissions) values
        ('${SUPER}', 'super_admin', '{}'), ('${LIMITED}', 'admin', '{"jobs": ["read"]}'), ('${GIFTER}', 'admin', '{"gifts": ["update"]}')`,
    );
  }, 180_000);

  afterAll(async () => {
    await su?.end();
    await db?.stop();
  });

  it("reprend les soldes existants en crédits offerts sans date", async () => {
    const { rows } = await su.query(
      "select source, quantity, remaining, expires_at from public.credit_grants where company_id = $1",
      [OLD],
    );
    expect(rows).toEqual([{ source: "admin_grant", quantity: 4, remaining: 4, expires_at: null }]);
    expect(await balance(OLD)).toBe(4);
  });

  describe("1. crédits mensuels Premium", () => {
    it("remet à 5 sans cumuler, et ne donne jamais deux fois la même période", async () => {
      const id = await company("premium");
      const p1 = period(-10, 20);
      const p2 = period(20, 50);
      await grantMonthly(id, p1);
      expect(await balance(id)).toBe(5);
      await publishLastMinute(su, id, "a");
      await publishLastMinute(su, id, "b");
      expect(await balance(id)).toBe(3);

      // Événement Stripe rejoué pour la même période : rien de plus
      await grantMonthly(id, p1);
      expect(await balance(id)).toBe(3);

      // Période suivante : le reste (3) expire, retour à 5 (et non 8)
      await grantMonthly(id, p2);
      expect(await balance(id)).toBe(5);
      expect(await cache(id)).toBe(5);
      await grantMonthly(id, p2);
      // Ancien événement reçu en retard : rien n'est rendu ni ajouté
      await grantMonthly(id, p1);
      expect(await grantMonthly(id, period(-12, 18))).toBeNull();
      expect(await balance(id)).toBe(5);

      const { rows } = await su.query(
        "select kind, quantity from public.credit_transactions where company_id = $1 order by created_at, kind",
        [id],
      );
      expect(rows.map((r: { kind: string; quantity: number }) => `${r.kind}${r.quantity}`).sort()).toEqual(
        ["consume-1", "consume-1", "expire-3", "grant5", "grant5"].sort(),
      );
    });
  });

  describe("2. Premium annuel : mois anniversaires", () => {
    it("calcule les mois comme Stripe (fins de mois ramenées au dernier jour)", async () => {
      const q = (anchor: string, at: string) =>
        su
          .query(
            "select to_char(period_start at time zone 'UTC', 'YYYY-MM-DD') s, to_char(period_end at time zone 'UTC', 'YYYY-MM-DD') e from public.premium_month_period($1, $2)",
            [anchor, at],
          )
          .then((r) => r.rows[0]);
      expect(await q("2027-01-31T10:00:00Z", "2027-02-15T00:00:00Z")).toEqual({ s: "2027-01-31", e: "2027-02-28" });
      expect(await q("2027-01-31T10:00:00Z", "2027-03-01T00:00:00Z")).toEqual({ s: "2027-02-28", e: "2027-03-31" });
      expect(await q("2027-01-31T10:00:00Z", "2027-04-02T00:00:00Z")).toEqual({ s: "2027-03-31", e: "2027-04-30" });
      expect(await q("2027-03-15T08:00:00Z", "2027-11-15T07:59:59Z")).toEqual({ s: "2027-10-15", e: "2027-11-15" });
      expect(await q("2027-03-15T08:00:00Z", "2027-11-15T08:00:00Z")).toEqual({ s: "2027-11-15", e: "2027-12-15" });
    });

    it("la tâche horaire attribue le mois en cours, une seule fois, et remet à 5 au mois suivant", async () => {
      const id = await company("premium");
      // Abonnement annuel commencé il y a 1 mois et 1 heure : un nouveau mois a commencé il y a 1 heure
      const anchor = (await su.query("select now() - interval '1 month' - interval '1 hour' as a")).rows[0].a;
      await su.query(
        `insert into public.company_subscriptions (company_id, plan, status, credit_mode, anchor, current_period_end)
         values ($1, 'premium', 'active', 'anniversary', $2, now() + interval '11 months')`,
        [id, anchor],
      );
      // Lot du mois précédent (se termine dans 1 seconde), en partie utilisé
      await su.query("select public.credit_grant_monthly_premium($1, $2, now() + interval '1 second')", [id, anchor]);
      await publishLastMinute(su, id);
      await new Promise((r) => setTimeout(r, 1100)); // le mois précédent est maintenant terminé
      expect(await balance(id)).toBe(0);

      await su.query("select public.credit_maintenance()");
      await su.query("select public.credit_maintenance()"); // relancée : pas de double attribution
      expect(await balance(id)).toBe(5);
      const { rows } = await su.query(
        "select count(*)::int n from public.credit_grants where company_id = $1 and source = 'monthly_premium'",
        [id],
      );
      expect(rows[0].n).toBe(2);
    });

    it("ignore les abonnements mensuels (crédits donnés par invoice.paid)", async () => {
      const id = await company("premium");
      await su.query(
        `insert into public.company_subscriptions (company_id, plan, status, credit_mode, anchor, current_period_end)
         values ($1, 'premium', 'active', 'invoice', now() - interval '3 days', now() + interval '27 days')`,
        [id],
      );
      await su.query("select public.credit_maintenance()");
      expect(await balance(id)).toBe(0);
    });
  });

  describe("3. ordre de consommation", () => {
    it("Premium du mois, puis l'expiration la plus proche, puis les crédits sans date", async () => {
      const id = await company("premium");
      await su.query("select public.credit_grant($1, 'admin_grant', 1, null, 'sans date')", [id]);
      await su.query("select public.credit_grant_purchase($1, 1, 'pi_ordre_12m')", [id]);
      await su.query("select public.credit_grant($1, 'admin_grant', 1, now() + interval '20 days', 'dans 20 jours')", [
        id,
      ]);
      await grantMonthly(id, period(-1, 29));
      await su.query(
        "update public.credit_grants set quantity = 1, remaining = 1 where company_id = $1 and source = 'monthly_premium'",
        [id],
      );

      for (let i = 0; i < 4; i++) await publishLastMinute(su, id, `o${i}`);
      const { rows } = await su.query(
        `select coalesce(g.reason, g.source) r from public.credit_transactions t join public.credit_grants g on g.id = t.grant_id
         where t.company_id = $1 and t.kind = 'consume' order by t.created_at, t.id`,
        [id],
      );
      expect(rows.map((r: { r: string }) => r.r)).toEqual([
        "Crédits Premium du mois",
        "dans 20 jours",
        "Achat de 1 crédit",
        "sans date",
      ]);
      await expect(publishLastMinute(su, id, "de trop")).rejects.toMatchObject({ code: "P0001" });
    });
  });

  describe("4. consommation concurrente", () => {
    it("deux publications simultanées avec un seul crédit : une seule réussit", async () => {
      const id = await company("premium");
      await su.query("select public.credit_grant_purchase($1, 1, 'pi_course')", [id]);
      const [a, b] = [await db.connect(), await db.connect()];
      const attempt = async (c: Client, title: string) => {
        await c.query("begin");
        await c.query("set local role authenticated");
        await c.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
        try {
          await c.query(
            `insert into public.jobs (company_id, title, status, "isLastMinute") values ($1, $2, 'published', true)`,
            [id, title],
          );
          await c.query("select pg_sleep(0.3)");
          await c.query("commit");
          return "ok";
        } catch (e) {
          await c.query("rollback");
          return (e as { code?: string }).code;
        }
      };
      const results = await Promise.all([attempt(a, "x"), attempt(b, "y")]);
      await a.end();
      await b.end();
      expect(results.sort()).toEqual(["P0001", "ok"]);
      expect(await balance(id)).toBe(0);
      const { rows } = await su.query("select remaining from public.credit_grants where company_id = $1", [id]);
      expect(rows[0].remaining).toBe(0);
    });
  });

  describe("5. fin de Premium", () => {
    it("les crédits mensuels disparaissent, achetés et offerts restent", async () => {
      const id = await company("premium");
      await grantMonthly(id, period(-5, 25));
      await su.query("select public.credit_grant_purchase($1, 10, 'pi_pack_fin')", [id]);
      await su.query("select public.credit_grant($1, 'admin_grant', 2, null, 'geste')", [id]);
      expect(await balance(id)).toBe(17);
      await su.query("update public.companies set subscription_status = 'standard' where id = $1", [id]);
      expect(await balance(id)).toBe(12);
      expect(await cache(id)).toBe(12);
    });

    it("filet de sécurité de la tâche horaire si le statut a changé sans le trigger", async () => {
      const id = await company("premium");
      await grantMonthly(id, period(-5, 25));
      await su.query("alter table public.companies disable trigger premium_credits_end");
      await su.query("update public.companies set subscription_status = 'standard' where id = $1", [id]);
      await su.query("alter table public.companies enable trigger premium_credits_end");
      expect(await balance(id)).toBe(5);
      await su.query("select public.credit_maintenance()");
      expect(await balance(id)).toBe(0);
    });
  });

  describe("6. crédits offerts par un admin", () => {
    const grant = (c: Client, as: string, args: unknown[]) =>
      asUser(c, as, () => c.query("select public.admin_grant_last_minute_credits($1, $2, $3, $4) as g", args));

    it("réservé aux admins ayant « Gestes commerciaux » ; motif et quantité contrôlés", async () => {
      const id = await company();
      await expect(grant(su, id, [id, 5, "moi-même", null])).rejects.toMatchObject({ code: "42501" });
      await expect(grant(su, LIMITED, [id, 5, "pas le droit", null])).rejects.toMatchObject({ code: "42501" });
      await expect(grant(su, SUPER, [id, 5, "  ", null])).rejects.toThrow(/motif est obligatoire/);
      await expect(grant(su, SUPER, [id, 0, "zéro", null])).rejects.toThrow(/1 à 100/);
      await expect(grant(su, SUPER, [id, 101, "trop", null])).rejects.toThrow(/1 à 100/);
      await expect(grant(su, SUPER, [id, 3, "passé", "2020-01-01T00:00:00Z"])).rejects.toThrow(/futur/);
      await grant(su, GIFTER, [id, 3, "Bienvenue", null]);
      expect(await balance(id)).toBe(3);
    });

    it("trace l'admin et le motif, et notifie l'entreprise", async () => {
      const id = await company();
      const expires = new Date(Date.now() + 40 * 86400e3).toISOString();
      const { rows } = await grant(su, SUPER, [id, 7, "Geste commercial", expires]);
      const g = (await su.query("select * from public.credit_grants where id = $1", [rows[0].g])).rows[0];
      expect(g).toMatchObject({ source: "admin_grant", quantity: 7, created_by: SUPER, reason: "Geste commercial" });
      const t = (
        await su.query("select actor_id, reason, kind, quantity from public.credit_transactions where grant_id = $1", [
          g.id,
        ])
      ).rows;
      expect(t).toEqual([{ actor_id: SUPER, reason: "Geste commercial", kind: "grant", quantity: 7 }]);
      const notif = (
        await su.query("select type, title, body, metadata from public.notifications where recipient_id = $1", [id])
      ).rows;
      expect(notif).toHaveLength(1);
      expect(notif[0]).toMatchObject({ type: "credits_gifted", title: "WeSafe vous offre 7 crédits Last Minute" });
      expect(notif[0].body).toMatch(/jusqu'au \d{2}\/\d{2}\/\d{4}\.$/);
      expect(notif[0].metadata).toMatchObject({ go: "credits", quantity: 7 });
    });

    it("respecte la date d'expiration", async () => {
      const id = await company();
      await su.query("select public.credit_grant($1, 'admin_grant', 2, now() + interval '1 second', 'court')", [id]);
      expect(await balance(id)).toBe(2);
      await new Promise((r) => setTimeout(r, 1200));
      expect(await balance(id)).toBe(0);
      await expect(publishLastMinute(su, id)).rejects.toMatchObject({ code: "P0001" });
      await su.query("select public.credit_maintenance()");
      const { rows } = await su.query(
        "select kind, quantity from public.credit_transactions where company_id = $1 and kind = 'expire'",
        [id],
      );
      expect(rows).toEqual([{ kind: "expire", quantity: -2 }]);
      expect(await cache(id)).toBe(0);
    });

    it("retire un crédit offert non utilisé avec un motif ; refuse les crédits achetés", async () => {
      const id = await company();
      const gift = (await grant(su, SUPER, [id, 5, "Erreur de saisie", null])).rows[0].g;
      const revoke = (as: string, args: unknown[]) =>
        asUser(su, as, () => su.query("select public.admin_revoke_credit_grant($1, $2, $3) as n", args));
      await expect(revoke(id, [gift, "moi", null])).rejects.toMatchObject({ code: "42501" });
      await expect(revoke(SUPER, [gift, "", null])).rejects.toThrow(/motif/);
      expect((await revoke(SUPER, [gift, "Trop offert", 2])).rows[0].n).toBe(2);
      expect(await balance(id)).toBe(3);
      expect((await revoke(SUPER, [gift, "Le reste", null])).rows[0].n).toBe(3);
      expect(await balance(id)).toBe(0);
      const purchase = (await su.query("select public.credit_grant_purchase($1, 10, 'pi_achat_revoke') as g", [id]))
        .rows[0].g;
      await expect(revoke(SUPER, [purchase, "non", null])).rejects.toThrow(/crédits offerts/);
    });
  });

  describe("achats, remboursements et compatibilité", () => {
    it("un achat n'est crédité qu'une fois (webhook rejoué), valable 12 mois, retiré si remboursé", async () => {
      const id = await company();
      await su.query("select public.credit_grant_purchase($1, 10, 'pi_pack_1')", [id]);
      await su.query("select public.credit_grant_purchase($1, 10, 'pi_pack_1')", [id]);
      expect(await balance(id)).toBe(10);
      const g = (
        await su.query(
          "select expires_at = created_at + interval '12 months' as ok from public.credit_grants where stripe_ref = 'pi_pack_1'",
        )
      ).rows[0];
      expect(g.ok).toBe(true);
      await publishLastMinute(su, id);
      expect(await su.query("select public.credit_refund_purchase('pi_pack_1') as n").then((r) => r.rows[0].n)).toBe(9);
      expect(await balance(id)).toBe(0);
    });

    it("convertit une écriture directe du serveur, ignore celle d'un client", async () => {
      const id = await company();
      await su.query("update public.companies set last_minute_credits = 6 where id = $1", [id]);
      expect(await balance(id)).toBe(6);
      await su.query("update public.companies set last_minute_credits = 4 where id = $1", [id]);
      expect(await balance(id)).toBe(4);
      await asUser(su, id, () => su.query("update public.companies set last_minute_credits = 99 where id = $1", [id]));
      expect(await cache(id)).toBe(4);
      expect(await balance(id)).toBe(4);
      // Compte créé avec un solde (réinitialisation de la démo)
      const demo = uuid("de");
      await su.query("insert into public.companies (id, last_minute_credits) values ($1, 8)", [demo]);
      expect(await balance(demo)).toBe(8);
    });

    it("chaque entreprise ne lit que ses crédits ; aucun client n'écrit dans le registre", async () => {
      const id = await company();
      await su.query("select public.credit_grant_purchase($1, 1, 'pi_rls')", [id]);
      const seen = await asUser(su, id, () => su.query("select company_id from public.credit_grants"));
      expect(new Set(seen.rows.map((r: { company_id: string }) => r.company_id))).toEqual(new Set([id]));
      const all = await asUser(su, SUPER, () =>
        su.query("select count(distinct company_id)::int n from public.credit_grants"),
      );
      expect(all.rows[0].n).toBeGreaterThan(3);
      await expect(
        asUser(su, id, () =>
          su.query(
            "insert into public.credit_grants (company_id, source, quantity, remaining, expires_at) values ($1, 'purchase', 50, 50, now() + interval '1 year')",
            [id],
          ),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asUser(su, id, () => su.query("select public.credit_grant_purchase($1, 50, 'pi_pirate')", [id])),
      ).rejects.toThrow(/permission denied/);
      await expect(asUser(su, id, () => su.query("update public.credit_grants set remaining = 99"))).rejects.toThrow(
        /permission denied/,
      );
    });
  });
});
