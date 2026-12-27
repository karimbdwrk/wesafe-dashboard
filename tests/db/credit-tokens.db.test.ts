// Migration 20270206090000_credit_tokens : un jeton unique par crédit Last Minute.

import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { asUser, MIGRATIONS as DIR, hasApp, startDb, type TestDb } from "./harness";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const BEFORE_TOKENS = [
  "20270115090000_last_minute_rules.sql",
  "20270204090000_plan_limits.sql",
  "20270205090000_credit_ledger.sql",
];
const TOKENS = "20270206090000_credit_tokens.sql";

let n = 0;
const uuid = (prefix: string) => `${prefix}${String(++n).padStart(8 - prefix.length, "0")}-0000-4000-8000-000000000000`;
const SUPER = "eeeeeeee-0000-4000-8000-000000000001";

let db: TestDb;
let su: Client;
let legacy: string; // entreprise avec un historique avant la migration
let legacyPurchase: string;

async function company(plan = "standard") {
  const id = uuid("c0");
  await su.query("insert into public.companies (id, subscription_status) values ($1, $2)", [id, plan]);
  return id;
}
const balance = async (id: string) =>
  (await su.query("select public.credit_balance($1) as b", [id])).rows[0].b as number;
const cache = async (id: string) =>
  (await su.query("select last_minute_credits as c from public.companies where id = $1", [id])).rows[0].c as number;
const statuses = async (id: string) =>
  Object.fromEntries(
    (
      await su.query(
        "select status, count(*)::int n from public.credit_tokens where company_id = $1 group by status order by status",
        [id],
      )
    ).rows.map((r: { status: string; n: number }) => [r.status, r.n]),
  );
const publish = (id: string, title = "Urgent") =>
  asUser(su, id, () =>
    su.query(`insert into public.jobs (company_id, title, status, "isLastMinute") values ($1, $2, 'published', true)`, [
      id,
      title,
    ]),
  );
const period = (startDays: number, endDays: number) => [
  new Date(Date.now() + startDays * 86400e3).toISOString(),
  new Date(Date.now() + endDays * 86400e3).toISOString(),
];

describe.skipIf(!hasApp)("jetons de crédits Last Minute", () => {
  beforeAll(async () => {
    db = await startDb(BEFORE_TOKENS);
    su = await db.connect();
    await su.query(`insert into public.admins (id, role, permissions) values ('${SUPER}', 'super_admin', '{}')`);

    // Historique avant la migration : pack de 10 (2 utilisés), don de 5 (2 retirés), achat remboursé
    legacy = await company();
    legacyPurchase = (await su.query("select public.credit_grant_purchase($1, 10, 'pi_legacy') as g", [legacy])).rows[0]
      .g;
    const gift = (await su.query("select public.credit_grant($1, 'admin_grant', 5, null, 'geste') as g", [legacy]))
      .rows[0].g;
    await publish(legacy, "a");
    await publish(legacy, "b");
    await asUser(su, SUPER, () => su.query("select public.admin_revoke_credit_grant($1, 'trop', 2)", [gift]));
    await su.query("select public.credit_grant_purchase($1, 3, 'pi_legacy_refund')", [legacy]);
    await su.query("select public.credit_refund_purchase('pi_legacy_refund')");

    await su.query(readFileSync(join(DIR, TOKENS), "utf8"));
    // Rejouable
    await su.query(readFileSync(join(DIR, TOKENS), "utf8"));
  }, 180_000);

  afterAll(async () => {
    await su?.end();
    await db?.stop();
  });

  it("reprend l'historique : un jeton par crédit, au bon statut, solde inchangé", async () => {
    expect(await statuses(legacy)).toEqual({ available: 11, refunded: 3, revoked: 2, used: 2 });
    expect(await balance(legacy)).toBe(11);
    expect(await cache(legacy)).toBe(11);
    const used = await su.query(
      `select count(*)::int n from public.credit_transactions t join public.credit_tokens k on k.id = t.token_id
       where t.company_id = $1 and t.kind = 'consume' and k.status = 'used' and k.job_id = t.job_id`,
      [legacy],
    );
    expect(used.rows[0].n).toBe(2);
    const lots = await su.query("select remaining from public.credit_grants where id = $1", [legacyPurchase]);
    expect(lots.rows[0].remaining).toBe(8);
  });

  it("chaque jeton a son identifiant et un code unique « LM-XXXX-XXXX »", async () => {
    const id = await company();
    await su.query("select public.credit_grant_purchase($1, 50, 'pi_codes')", [id]);
    const { rows } = await su.query("select id, code from public.credit_tokens where company_id = $1", [id]);
    expect(rows).toHaveLength(50);
    expect(new Set(rows.map((r: { code: string }) => r.code)).size).toBe(50);
    for (const r of rows) expect(r.code).toMatch(/^LM-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  });

  it("le jeton qui expire le plus tôt part en premier, Premium du mois compris", async () => {
    const id = await company("premium");
    await su.query("select public.credit_grant($1, 'admin_grant', 1, null, 'sans date')", [id]);
    await su.query("select public.credit_grant_purchase($1, 1, 'pi_ordre')", [id]); // 12 mois
    await su.query("select public.credit_grant($1, 'admin_grant', 1, now() + interval '5 days', 'dans 5 jours')", [id]);
    const [start, end] = period(-1, 29);
    await su.query("select public.credit_grant_monthly_premium($1, $2, $3)", [id, start, end]); // 5 jetons, 29 jours

    for (let i = 0; i < 8; i++) await publish(id, `o${i}`);
    const { rows } = await su.query(
      `select coalesce(g.reason, g.source) r from public.credit_tokens k join public.credit_grants g on g.id = k.grant_id
       where k.company_id = $1 and k.status = 'used' order by k.used_at, k.id`,
      [id],
    );
    expect(rows.map((r: { r: string }) => r.r)).toEqual([
      "dans 5 jours",
      ...Array(5).fill("Crédits Premium du mois"),
      "Achat de 1 crédit",
      "sans date",
    ]);
    await expect(publish(id, "de trop")).rejects.toMatchObject({ code: "P0001" });
    const job = await su.query(
      "select count(*)::int n from public.credit_tokens k join public.jobs j on j.id = k.job_id where k.company_id = $1",
      [id],
    );
    expect(job.rows[0].n).toBe(8);
  });

  it("deux publications simultanées avec un seul jeton : une seule réussit", async () => {
    const id = await company();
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
    expect(await statuses(id)).toEqual({ used: 1 });
  });

  it("retraits, remboursement, échéance et fin de Premium ferment les jetons", async () => {
    const id = await company("premium");
    const gift = (await su.query("select public.credit_grant($1, 'admin_grant', 5, null, 'geste') as g", [id])).rows[0]
      .g;
    await asUser(su, SUPER, () => su.query("select public.admin_revoke_credit_grant($1, 'trop', 2)", [gift]));
    await su.query("select public.credit_grant_purchase($1, 4, 'pi_rembourse')", [id]);
    await su.query("select public.credit_refund_purchase('pi_rembourse')");
    const [start, end] = period(-3, 27);
    await su.query("select public.credit_grant_monthly_premium($1, $2, $3)", [id, start, end]);
    await su.query("update public.companies set subscription_status = 'standard' where id = $1", [id]);
    const soon = (
      await su.query("select public.credit_grant($1, 'admin_grant', 2, now() + interval '1 hour', 'court') as g", [id])
    ).rows[0].g;
    // Échéance atteinte (lot et jetons portent la même date)
    await su.query("update public.credit_grants set expires_at = now() - interval '1 minute' where id = $1", [soon]);
    await su.query("update public.credit_tokens set expires_at = now() - interval '1 minute' where grant_id = $1", [
      soon,
    ]);
    expect(await balance(id)).toBe(3);
    await su.query("select public.credit_maintenance()");
    expect(await statuses(id)).toEqual({ available: 3, expired: 7, refunded: 4, revoked: 2 });
    const lots = await su.query("select remaining from public.credit_grants where id = $1", [gift]);
    expect(lots.rows[0].remaining).toBe(3);
    expect(await cache(id)).toBe(3);
  });

  it("une écriture directe du solde par le serveur ajoute ou retire des jetons", async () => {
    const id = await company();
    await su.query("update public.companies set last_minute_credits = 6 where id = $1", [id]);
    await su.query("update public.companies set last_minute_credits = 4 where id = $1", [id]);
    expect(await statuses(id)).toEqual({ adjusted: 2, available: 4 });
    expect(await balance(id)).toBe(4);
  });

  it("chaque entreprise ne lit que ses jetons ; aucun client n'en écrit", async () => {
    const id = await company();
    await su.query("select public.credit_grant_purchase($1, 2, 'pi_rls')", [id]);
    const seen = await asUser(su, id, () => su.query("select distinct company_id from public.credit_tokens"));
    expect(seen.rows).toEqual([{ company_id: id }]);
    await expect(
      asUser(su, id, () =>
        su.query("update public.credit_tokens set status = 'available' where company_id = $1", [id]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(su, id, () =>
        su.query(
          "insert into public.credit_tokens (company_id, grant_id, source) select company_id, grant_id, source from public.credit_tokens limit 1",
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});
