// Migration 20270210090000_recycling_alerts_region : recyclages ciblés (centres Premium)
// prévenus plus tôt, sur toute la région du candidat, avec le centre mis en avant
// et un compteur anonyme pour le centre.

import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { asUser, MIGRATIONS as DIR, hasApp, startDb, type TestDb } from "./harness";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATION = "20270210090000_recycling_alerts_region.sql";

// Socle : tables de la première version (20261225090000, qui planifie aussi une tâche
// cron absente ici) et du catalogue, réduites aux colonnes lues par la fonction.
const BEFORE = `
create table public.profiles (
	id uuid primary key,
	profile_status text default 'verified',
	postcode text,
	department_code text,
	region_code text,
	recycling_alerts boolean not null default false
);
create table public.user_cnaps_cards (user_id uuid, type text, expires_at date, status text default 'verified');
create table public.user_diplomas (user_id uuid, type text, expires_at date, status text default 'verified');
create table public.user_certifications (user_id uuid, type text, expires_at date, status text default 'verified');
create table public.trainings (
	id uuid primary key default gen_random_uuid(),
	center_id uuid references public.training_centers (id),
	category_code text,
	status text default 'published',
	location_type text default 'onsite',
	department_code text
);
create function public.is_publishable(t public.trainings) returns boolean language sql stable as $$ select true $$;
create table public.training_sessions (
	id uuid primary key default gen_random_uuid(),
	training_id uuid references public.trainings (id),
	status text default 'scheduled',
	start_date date,
	capacity integer default 10,
	seats_taken integer default 0,
	registration_deadline date
);
create table public.recycling_alert_log (
	candidate_id uuid not null references public.profiles (id) on delete cascade,
	doc_key text not null,
	expires_at date not null,
	category_code text not null,
	sessions_count integer not null default 0,
	sent_at timestamptz not null default now(),
	primary key (candidate_id, doc_key, expires_at)
);
alter table public.recycling_alert_log enable row level security;
revoke all on public.recycling_alert_log from anon, authenticated;
create function public.training_notify(p_recipient uuid, p_type text, p_title text, p_body text,
	p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
	insert into public.notifications (recipient_id, type, title, body, entity_type, entity_id, metadata)
	values (p_recipient, p_type, p_title, p_body, p_entity_type, p_entity_id, p_metadata);
end;
$$;
`;

let n = 0;
const id = (p = "a1") => `${p}${String(++n).padStart(6, "0")}-0000-4000-8000-000000000000`;
const days = (d: number) => new Date(Date.now() + d * 86400e3).toISOString().slice(0, 10);

let db: TestDb;
let su: Client;

async function center(name: string, plan = "center_premium") {
  const c = id("ce");
  await su.query("insert into public.training_centers (id, name, subscription_status) values ($1, $2, $3)", [
    c,
    name,
    plan,
  ]);
  return c;
}
async function training(centerId: string, category: string, dept: string, start = 30, location = "onsite") {
  const t = (
    await su.query(
      "insert into public.trainings (center_id, category_code, department_code, location_type) values ($1, $2, $3, $4) returning id",
      [centerId, category, dept, location],
    )
  ).rows[0].id as string;
  await su.query("insert into public.training_sessions (training_id, start_date) values ($1, $2)", [t, days(start)]);
  return t;
}
async function candidate({ dept = "69", region = "84", consent = true } = {}) {
  const c = id("ca");
  await su.query(
    "insert into public.profiles (id, department_code, region_code, recycling_alerts) values ($1, $2, $3, $4)",
    [c, dept, region, consent],
  );
  return c;
}
const card = (user: string, expiresIn: number, type = "SURVEILLANCE_HUMAINE") =>
  su.query("insert into public.user_cnaps_cards (user_id, type, expires_at) values ($1, $2, $3)", [
    user,
    type,
    days(expiresIn),
  ]);
const send = () => su.query("select public.send_recycling_alerts() as n").then((r) => r.rows[0].n as number);
const notifs = (user: string) =>
  su.query("select body, metadata from public.notifications where recipient_id = $1", [user]).then((r) => r.rows);
const reset = () =>
  su.query(
    "truncate public.notifications, public.recycling_alert_log, public.training_sessions, public.user_cnaps_cards, public.user_diplomas, public.user_certifications; delete from public.trainings; delete from public.profiles; delete from public.training_centers;",
  );

describe.skipIf(!hasApp)("recyclages ciblés (région, échéances, centre mis en avant)", () => {
  beforeAll(async () => {
    db = await startDb([MIGRATION], { before: BEFORE });
    su = await db.connect();
  }, 180_000);

  afterAll(async () => {
    await su?.end();
    await db?.stop();
  });

  it("région d'un département et d'un code postal", async () => {
    const { rows } = await su.query(
      "select public.department_region('69') a, public.department_region('2a') b, public.department_region('974') c, public.postcode_department('20100') d",
    );
    expect(rows[0]).toEqual({ a: "84", b: "94", c: "04", d: "2A" });
  });

  it("carte CNAPS prévenue 6 mois avant, session d'un autre département de la région, centre nommé", async () => {
    await reset();
    const cPremium = await center("Centre Alpes Sécurité");
    const t = await training(cPremium, "mac_aps", "38"); // Isère, même région que le Rhône
    const user = await candidate({ dept: "69", region: "84" });
    await card(user, 150);
    expect(await send()).toBe(1);
    const [notif] = await notifs(user);
    expect(notif.body).toContain("Centre Alpes Sécurité propose une session de recyclage le");
    expect(notif.body).toContain("dans votre région");
    expect(notif.metadata.training_id).toBe(t);
    // Une seule alerte par document et par échéance
    expect(await send()).toBe(0);
  });

  it("au-delà de 6 mois, autre région, centre non Premium ou sans consentement : rien", async () => {
    await reset();
    const cPremium = await center("Premium Lyon");
    const cPlus = await center("Plus Lyon", "center_plus");
    await training(cPremium, "mac_aps", "13"); // Provence, autre région
    await training(cPlus, "mac_aps", "69");
    const far = await candidate();
    await card(far, 200);
    const other = await candidate();
    await card(other, 100);
    const refused = await candidate({ consent: false });
    await card(refused, 100);
    expect(await send()).toBe(0);
  });

  it("SSIAP prévenu 3 mois avant seulement", async () => {
    await reset();
    const c = await center("Centre Feu");
    await training(c, "ssiap_1", "69");
    const early = await candidate();
    await su.query("insert into public.user_diplomas (user_id, type, expires_at) values ($1, 'ssiap_1', $2)", [
      early,
      days(120),
    ]);
    expect(await send()).toBe(0);
    const due = await candidate();
    await su.query("insert into public.user_diplomas (user_id, type, expires_at) values ($1, 'ssiap_1', $2)", [
      due,
      days(80),
    ]);
    expect(await send()).toBe(1);
    expect((await notifs(due))[0].body).toContain("dans votre département");
  });

  it("plusieurs formations : nombre de sessions, catalogue (pas de training_id), compteur des centres", async () => {
    await reset();
    const a = await center("A");
    const b = await center("B");
    await training(a, "mac_aps", "69");
    await training(b, "mac_aps", "42");
    const user = await candidate();
    await card(user, 120);
    expect(await send()).toBe(1);
    const [notif] = await notifs(user);
    expect(notif.body).toContain("2 sessions de recyclage sont ouvertes dans votre région");
    expect(notif.metadata.training_id).toBeUndefined();
    expect(notif.metadata.training_ids).toHaveLength(2);

    const stats = (c: string) =>
      asUser(su, c, () => su.query("select * from public.center_recycling_alert_stats()")).then((r) => r.rows[0]);
    expect((await stats(a)).total).toBe(1);
    expect((await stats(b)).last_30_days).toBe(1);
    const outsider = await center("C");
    expect((await stats(outsider)).total).toBe(0);
  });

  it("migration rejouable", async () => {
    await su.query(readFileSync(join(DIR, MIGRATION), "utf8"));
  });
});
