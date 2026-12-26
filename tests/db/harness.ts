// Banc de test des migrations de l'app sur un Postgres 17 jetable (embedded-postgres,
// sans Docker) : socle stubs.sql puis les migrations demandées, lues dans
// ../wesafe-app/supabase/migrations (ou WESAFE_APP_DIR).

import EmbeddedPostgres from "embedded-postgres";
import type { Client } from "pg";

import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

export const APP_DIR = resolve(process.env.WESAFE_APP_DIR ?? resolve(__dirname, "../../../wesafe-app"));
export const MIGRATIONS = join(APP_DIR, "supabase/migrations");
export const hasApp = existsSync(MIGRATIONS);

async function freePort() {
  return new Promise<number>((ok, ko) => {
    const srv = createServer();
    srv.listen(0, () => {
      const port = (srv.address() as { port: number }).port;
      srv.close(() => ok(port));
    });
    srv.on("error", ko);
  });
}

/**
 * Liens des bibliothèques du binaire Postgres : normalement créés par le script
 * d'installation du paquet, que npm n'exécute pas sans autorisation.
 */
function hydrateSymlinks() {
  const root = resolve(__dirname, `../../node_modules/@embedded-postgres/${process.platform}-${process.arch}`);
  const file = join(root, "native/pg-symlinks.json");
  if (!existsSync(file)) return;
  for (const { source, target } of JSON.parse(readFileSync(file, "utf8")) as { source: string; target: string }[]) {
    const targetPath = resolve(root, target);
    if (existsSync(targetPath)) continue;
    symlinkSync(relative(dirname(targetPath), resolve(root, source)), targetPath);
  }
}

export interface TestDb {
  /** Nouvelle connexion (superutilisateur : serveur / service role). */
  connect(): Promise<Client>;
  stop(): Promise<void>;
}

export async function startDb(migrations: string[], opts: { before?: string } = {}): Promise<TestDb> {
  hydrateSymlinks();

  const dir = mkdtempSync(join(tmpdir(), "wesafe-pg-"));
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    port: await freePort(),
    user: "postgres",
    password: "postgres",
    persistent: false,
    onLog: () => undefined,
    onError: () => undefined,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("wesafe");

  const connect = async () => {
    const c = pg.getPgClient("wesafe");
    await c.connect();
    return c;
  };

  const admin = await connect();
  await admin.query(readFileSync(join(__dirname, "stubs.sql"), "utf8"));
  if (opts.before) await admin.query(opts.before);
  for (const m of migrations) await admin.query(readFileSync(join(MIGRATIONS, m), "utf8"));
  await admin.end();

  return {
    connect,
    async stop() {
      await pg.stop();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Exécute fn dans une transaction en tant qu'utilisateur connecté (rôle authenticated). */
export async function asUser<T>(client: Client, userId: string, fn: () => Promise<T>): Promise<T> {
  await client.query("begin");
  try {
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const out = await fn();
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback");
    throw e;
  }
}
