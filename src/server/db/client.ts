/**
 * Database access. Production and CI use DATABASE_URL. For the local run path
 * with no provisioning required, an embedded PostgreSQL is started on a local
 * port with a persistent data dir under .localdb/ (dev/test only deviation,
 * recorded in QUESTIONS.md).
 */
import fs from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { config } from "../env";

let poolPromise: Promise<Pool> | null = null;
let embeddedHandle: { stop: () => Promise<void> } | null = null;
const activeTransactions = new WeakSet<PoolClient>();

/** Per-connection safety: never let an aborted request's transaction block others forever. */
const TRANSACTION_TIMEOUT_MS = 20_000;
const SAFETY_OPTIONS = `-c idle_in_transaction_session_timeout=${TRANSACTION_TIMEOUT_MS}`;

export function withSafetyOptions(url: string): string {
  const parsed = new URL(url);
  // Neon's transaction pooler rejects this startup parameter. The app sets
  // it inside each transaction instead when going through the pooler.
  if (/^[^.]+-pooler\./.test(parsed.hostname) && parsed.hostname.endsWith(".neon.tech")) return url;
  const existing = parsed.searchParams.get("options");
  parsed.searchParams.set("options", existing ? `${existing} ${SAFETY_OPTIONS}` : SAFETY_OPTIONS);
  return parsed.toString();
}

async function tryConnect(url: string, timeoutMs = 1500): Promise<Pool | null> {
  // Probe with a throwaway client; return a properly sized shared pool on success.
  const probe = new Pool({ connectionString: url, max: 1 });
  try {
    await withTimeout(probe.query("SELECT 1"), timeoutMs);
    await probe.end().catch(() => {});
    return new Pool({ connectionString: withSafetyOptions(url) });
  } catch {
    await probe.end().catch(() => {});
    return null;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)),
  ]);
}

async function startEmbedded(): Promise<Pool> {
  const EmbeddedPostgres = (await import("embedded-postgres")).default;
  const dataDir = path.resolve(process.cwd(), config.db.dataDir);
  fs.mkdirSync(dataDir, { recursive: true });
  // Remove a stale pid file left by an unclean shutdown (dead pid only).
  const pidFile = path.join(dataDir, "postmaster.pid");
  if (fs.existsSync(pidFile)) {
    try {
      const pid = Number(fs.readFileSync(pidFile, "utf8").split("\n")[0]);
      try {
        process.kill(pid, 0);
      } catch {
        fs.rmSync(pidFile); // process is gone; the file is stale
      }
    } catch {
      // unreadable pid file: leave it to postgres to complain
    }
  }
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "deeppick",
    password: "deeppick",
    port: config.db.port,
    persistent: true,
  });
  // initialise() runs initdb; skip it when the cluster already exists.
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase(config.db.name);
  } catch {
    // already exists
  }
  embeddedHandle = { stop: () => pg.stop() };
  const url = `postgres://deeppick:deeppick@127.0.0.1:${config.db.port}/${config.db.name}`;
  return new Pool({ connectionString: withSafetyOptions(url) });
}

export async function getPool(): Promise<Pool> {
  if (!config.db.url && (
    process.env.VERCEL === "1" || process.env.NETLIFY === "true" || process.env.DK_DEPLOYMENT === "production"
  )) {
    throw new Error("Database not configured: set DATABASE_URL to the hosted PostgreSQL connection string.");
  }
  if (!poolPromise) {
    poolPromise = (async () => {
      if (config.db.url) return new Pool({
        connectionString: withSafetyOptions(config.db.url),
        max: 5,
        connectionTimeoutMillis: 10_000,
      });
      // No DATABASE_URL: prefer an already-running local embedded instance.
      const hostUrl = `postgres://deeppick:deeppick@127.0.0.1:${config.db.port}/postgres`;
      const live = await tryConnect(hostUrl);
      if (live) {
        await ensureDatabase(live, config.db.name);
        await live.end().catch(() => {});
        return new Pool({ connectionString: withSafetyOptions(localDbUrl()) });
      }
      return startEmbedded();
    })();
  }
  return poolPromise;
}

export function localDbUrl(): string {
  return `postgres://deeppick:deeppick@127.0.0.1:${config.db.port}/${config.db.name}`;
}

async function ensureDatabase(pool: Pool, name: string): Promise<void> {
  const r = await pool.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
  if (!r.rowCount) await pool.query(`CREATE DATABASE "${name}"`);
}

/** Test/script helper: fully stop the embedded database if this process owns it. */
export async function stopDb(): Promise<void> {
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.end().catch(() => {});
    poolPromise = null;
  }
  if (embeddedHandle) {
    await embeddedHandle.stop().catch(() => {});
    embeddedHandle = null;
  }
}

export async function withClient<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const pool = await getPool();
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return withClient(async (c) => {
    await c.query("BEGIN");
    try {
      await c.query(`SET LOCAL idle_in_transaction_session_timeout = ${TRANSACTION_TIMEOUT_MS}`);
      activeTransactions.add(c);
      const result = await fn(c);
      await c.query("COMMIT");
      return result;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      activeTransactions.delete(c);
    }
  });
}

/** Let an optional lookup fail without aborting the caller's transaction. */
export async function optionalQuery<T>(
  c: PoolClient,
  warning: string,
  query: () => Promise<T>,
): Promise<T | undefined> {
  const inTransaction = activeTransactions.has(c);
  if (inTransaction) await c.query("SAVEPOINT optional_lookup");
  let result: T | undefined;
  try {
    result = await query();
  } catch (error) {
    if (inTransaction) await c.query("ROLLBACK TO SAVEPOINT optional_lookup");
    console.warn(warning, error);
  }
  if (inTransaction) await c.query("RELEASE SAVEPOINT optional_lookup");
  return result;
}
