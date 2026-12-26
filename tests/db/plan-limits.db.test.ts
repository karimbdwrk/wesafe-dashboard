// Migration 20270204090000_plan_limits : quotas dans plan_limits, quota d'offres
// des entreprises appliqué en base (scénario 7 de la mission tarifs).
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { planLimitRows } from "../../src/lib/billing/plan-limits.ts";
import { asUser, hasApp, startDb, type TestDb } from "./harness";

const MIGRATION = "20270204090000_plan_limits.sql";
const STD = "11111111-1111-4111-8111-111111111111";
const PLUS = "22222222-2222-4222-8222-222222222222";
const PREM = "33333333-3333-4333-8333-333333333333";
const RACE = "44444444-4444-4444-8444-444444444444";
const OLD = "55555555-5555-4555-8555-555555555555";
const ADMIN = "99999999-9999-4999-8999-999999999999";

let db: TestDb;
let su: Client;

// Offres existantes avant la migration (reprise dans le journal)
const BEFORE = `
insert into public.companies (id, subscription_status) values ('${OLD}', 'standard');
insert into public.jobs (company_id, title, status, created_at) values
	('${OLD}', 'récente 1', 'published', now() - interval '3 days'),
	('${OLD}', 'récente 2', 'published', now() - interval '10 days'),
	('${OLD}', 'ancienne', 'published', now() - interval '40 days'),
	('${OLD}', 'brouillon', 'draft', now() - interval '1 day');
`;

const publish = (c: Client, company: string, title: string, status = "published") =>
  asUser(c, company, () =>
    c.query("insert into public.jobs (company_id, title, status) values ($1, $2, $3) returning id", [
      company,
      title,
      status,
    ]),
  ).then((r) => r.rows[0].id as string);

const quota = (c: Client, company: string) =>
  asUser(c, company, () => c.query("select * from public.company_job_quota()")).then((r) => r.rows[0]);

describe.skipIf(!hasApp)("plan_limits et quota d'offres en base", () => {
  beforeAll(async () => {
    db = await startDb([MIGRATION], { before: BEFORE });
    su = await db.connect();
    await su.query(
      `insert into public.companies (id, subscription_status) values
        ('${STD}', 'standard'), ('${PLUS}', 'standard_plus'), ('${PREM}', 'premium'), ('${RACE}', 'standard');
       insert into public.admins (id, role) values ('${ADMIN}', 'super_admin');`,
    );
  }, 120_000);

  afterAll(async () => {
    await su?.end();
    await db?.stop();
  });

  it("contient les quotas de la grille, lisibles par tous, non modifiables par un client", async () => {
    const { rows } = await su.query("select * from public.plan_limits order by plan_key");
    const strip = ({ updated_at: _u, ...r }: Record<string, unknown>) => r;
    expect(rows.map(strip)).toEqual([...planLimitRows()].sort((a, b) => a.plan_key.localeCompare(b.plan_key)));

    await su.query("begin; set local role anon");
    expect((await su.query("select count(*)::int as n from public.plan_limits")).rows[0].n).toBe(6);
    await expect(su.query("update public.plan_limits set max_jobs_30d = 99")).rejects.toThrow(/permission denied/);
    await su.query("rollback");
  });

  it("lit les limites des centres dans la table (formule inconnue = Standard)", async () => {
    const { rows } = await su.query(`select
      public.center_plan_max_sessions('center_standard') s0, public.center_plan_max_sessions('center_plus') s1,
      public.center_plan_max_sessions('center_premium') s2, public.center_plan_max_sessions(null) s3,
      public.center_plan_max_trainers('center_plus') t1, public.center_plan_max_trainer_offers('center_plus') o1,
      public.center_plan_max_trainer_offers('center_premium') o2, public.center_plan_max_trainers('standard') t9`);
    expect(rows[0]).toEqual({ s0: 3, s1: 15, s2: null, s3: 3, t1: 15, o1: 10, o2: null, t9: 3 });
  });

  it("reprend les offres publiées des 30 derniers jours", async () => {
    expect(await quota(su, OLD)).toMatchObject({ plan: "standard", max_jobs: 3, used: 2 });
  });

  it("Standard : 3 publications sur 30 jours, la 4e est refusée", async () => {
    await publish(su, STD, "brouillon", "draft"); // un brouillon ne compte pas
    for (const t of ["a", "b", "c"]) await publish(su, STD, t);
    expect(await quota(su, STD)).toMatchObject({ max_jobs: 3, used: 3 });
    await expect(publish(su, STD, "d")).rejects.toMatchObject({
      code: "P0001",
      message: expect.stringMatching(/^Limite de votre abonnement : 3 offres publiées sur 30 jours glissants/),
    });
  });

  it("archiver puis republier la même offre ne consomme pas de place ; supprimer n'en rend pas", async () => {
    const { rows } = await su.query(
      "select id from public.jobs where company_id = $1 and status = 'published' limit 1",
      [STD],
    );
    const id = rows[0].id;
    await asUser(su, STD, () => su.query("update public.jobs set status = 'archived' where id = $1", [id]));
    await asUser(su, STD, () => su.query("update public.jobs set status = 'published' where id = $1", [id]));
    await asUser(su, STD, () => su.query("delete from public.jobs where id = $1", [id]));
    expect((await quota(su, STD)).used).toBe(3);
    // Le brouillon ne peut pas être publié : quota atteint
    await expect(
      asUser(su, STD, () =>
        su.query("update public.jobs set status = 'published' where company_id = $1 and status = 'draft'", [STD]),
      ),
    ).rejects.toMatchObject({ code: "P0001" });
  });

  it("Standard+ : 10 publications ; Premium : illimité", async () => {
    for (let i = 0; i < 10; i++) await publish(su, PLUS, `p${i}`);
    await expect(publish(su, PLUS, "p10")).rejects.toMatchObject({ code: "P0001" });
    for (let i = 0; i < 15; i++) await publish(su, PREM, `x${i}`);
    expect(await quota(su, PREM)).toMatchObject({ plan: "premium", max_jobs: null, used: 15 });
  });

  it("le serveur et les admins ne sont pas limités", async () => {
    // STD a déjà atteint ses 3 offres
    await su.query("insert into public.jobs (company_id, title, status) values ($1, 'serveur', 'published')", [STD]);
    await asUser(su, ADMIN, () =>
      su.query("insert into public.jobs (company_id, title, status) values ($1, 'admin', 'published')", [STD]),
    );
    const { rows } = await su.query(
      "select count(*)::int as n from public.jobs where company_id = $1 and title in ('serveur', 'admin')",
      [STD],
    );
    expect(rows[0].n).toBe(2);
    expect((await quota(su, STD)).used).toBe(3);
  });

  it("refuse l'appel direct de la fonction de contrôle", async () => {
    await expect(
      asUser(su, STD, () => su.query("select public.job_check_publication_quota($1, gen_random_uuid())", [PREM])),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(asUser(su, STD, () => su.query("select * from public.company_job_usage($1)", [PREM]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("deux publications simultanées pour la dernière place : une seule passe", async () => {
    await publish(su, RACE, "r1");
    await publish(su, RACE, "r2");
    const [a, b] = [await db.connect(), await db.connect()];
    const attempt = async (c: Client, title: string) => {
      await c.query("begin");
      await c.query("set local role authenticated");
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [RACE]);
      try {
        await c.query("insert into public.jobs (company_id, title, status) values ($1, $2, 'published')", [
          RACE,
          title,
        ]);
        await c.query("select pg_sleep(0.3)"); // garde le verrou pendant que l'autre attend
        await c.query("commit");
        return "ok";
      } catch (e) {
        await c.query("rollback");
        return (e as { code?: string }).code;
      }
    };
    const results = await Promise.all([attempt(a, "r3"), attempt(b, "r3bis")]);
    await a.end();
    await b.end();
    expect(results.sort()).toEqual(["P0001", "ok"]);
    expect((await quota(su, RACE)).used).toBe(3);
  });
});
