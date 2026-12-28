// Migration 20270209090000_job_republish_charges : remettre en ligne une offre
// archivée prend une nouvelle place du quota et, pour une Last Minute, un nouveau crédit.

import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { asUser, MIGRATIONS as DIR, hasApp, startDb, type TestDb } from "./harness";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const REPUBLISH = "20270209090000_job_republish_charges.sql";
const MIGRATIONS = [
  "20270115090000_last_minute_rules.sql",
  "20270204090000_plan_limits.sql",
  "20270205090000_credit_ledger.sql",
  "20270206090000_credit_tokens.sql",
  REPUBLISH,
];

let n = 0;
const uuid = () => `c1${String(++n).padStart(6, "0")}-0000-4000-8000-000000000000`;

let db: TestDb;
let su: Client;

async function company(plan = "standard") {
  const id = uuid();
  await su.query("insert into public.companies (id, subscription_status) values ($1, $2)", [id, plan]);
  return id;
}
const insertJob = (c: string, lastMinute = false) =>
  asUser(su, c, () =>
    su.query(
      `insert into public.jobs (company_id, title, status, "isLastMinute") values ($1, 'Agent', 'published', $2) returning id`,
      [c, lastMinute],
    ),
  ).then((r) => r.rows[0].id as string);
const setStatus = (c: string, job: string, status: string) =>
  asUser(su, c, () => su.query("update public.jobs set status = $2 where id = $1", [job, status]));
const used = (c: string) =>
  asUser(su, c, () => su.query("select used from public.company_job_quota()")).then((r) => r.rows[0].used as number);
const balance = (c: string) =>
  su.query("select public.credit_balance($1) as b", [c]).then((r) => r.rows[0].b as number);
const row = (job: string) => su.query("select * from public.jobs where id = $1", [job]).then((r) => r.rows[0]);
const grant = (c: string) => su.query("select public.credit_grant($1, 'admin_grant', 2, null, 'test')", [c]);

describe.skipIf(!hasApp)("remise en ligne d'une offre archivée", () => {
  beforeAll(async () => {
    db = await startDb(MIGRATIONS);
    su = await db.connect();
  }, 180_000);

  afterAll(async () => {
    await su?.end();
    await db?.stop();
  });

  it("archiver ne rend pas de place, remettre en ligne en prend une nouvelle", async () => {
    const c = await company("standard_plus");
    const job = await insertJob(c);
    expect(await used(c)).toBe(1);
    await setStatus(c, job, "archived");
    expect((await row(job)).archived_at).not.toBeNull();
    expect(await used(c)).toBe(1);
    await setStatus(c, job, "published");
    expect(await used(c)).toBe(2);
  });

  it("brouillon puis remise en ligne sans archivage : pas de nouvelle place", async () => {
    const c = await company("standard_plus");
    const job = await insertJob(c);
    await setStatus(c, job, "draft");
    await setStatus(c, job, "published");
    expect(await used(c)).toBe(1);
  });

  it("archivée, passée en brouillon puis publiée : nouvelle place quand même", async () => {
    const c = await company("standard_plus");
    const job = await insertJob(c);
    await setStatus(c, job, "archived");
    await setStatus(c, job, "draft");
    await setStatus(c, job, "published");
    expect(await used(c)).toBe(2);
  });

  it("quota atteint : remise en ligne refusée", async () => {
    const c = await company("standard");
    const a = await insertJob(c);
    await insertJob(c);
    await setStatus(c, a, "archived");
    await insertJob(c);
    expect(await used(c)).toBe(3);
    await expect(setStatus(c, a, "published")).rejects.toThrow(/Limite de votre abonnement/);
    expect((await row(a)).status).toBe("archived");
  });

  it("Last Minute : un crédit à chaque mise en ligne, refus sans crédit", async () => {
    const c = await company("premium");
    await grant(c);
    const job = await insertJob(c, true);
    expect(await balance(c)).toBe(1);
    await setStatus(c, job, "archived");
    expect((await row(job)).last_minute_charged).toBe(false);
    await setStatus(c, job, "published");
    expect(await balance(c)).toBe(0);
    expect((await row(job)).last_minute_charged).toBe(true);
    await setStatus(c, job, "archived");
    await expect(setStatus(c, job, "published")).rejects.toThrow(/Aucun crédit Last Minute/);
    // Passer par un brouillon ne contourne pas le débit
    await setStatus(c, job, "draft");
    await expect(setStatus(c, job, "published")).rejects.toThrow(/Aucun crédit Last Minute/);
  });

  it("Last Minute dont la date de début est passée : remise en ligne refusée, sans débit", async () => {
    const c = await company("premium");
    await grant(c);
    const job = await insertJob(c, true);
    await setStatus(c, job, "archived");
    await su.query("update public.jobs set start_date = current_date - 3 where id = $1", [job]);
    await expect(setStatus(c, job, "published")).rejects.toThrow(/date de début/);
    expect(await balance(c)).toBe(1);
  });

  it("Last Minute remise en ligne : de nouveau listée 7 jours", async () => {
    const c = await company("premium");
    await grant(c);
    const job = await insertJob(c, true);
    await su.query(
      "update public.jobs set created_at = now() - interval '20 days', last_published_at = now() - interval '20 days' where id = $1",
      [job],
    );
    const listed = () =>
      su.query("select public.is_listed(j) as l from public.jobs j where id = $1", [job]).then((r) => r.rows[0].l);
    expect(await listed()).toBe(false);
    await setStatus(c, job, "archived");
    await setStatus(c, job, "published");
    expect(await listed()).toBe(true);
  });

  it("un client ne peut pas écrire les dates d'archivage et de mise en ligne", async () => {
    const c = await company("premium");
    const job = await insertJob(c);
    const before = await row(job);
    await asUser(su, c, () =>
      su.query(
        "update public.jobs set last_published_at = now() + interval '1 year', archived_at = now() where id = $1",
        [job],
      ),
    );
    const after = await row(job);
    expect(after.last_published_at).toEqual(before.last_published_at);
    expect(after.archived_at).toBeNull();
  });

  it("migration rejouable", async () => {
    await su.query(readFileSync(join(DIR, REPUBLISH), "utf8"));
  });
});
