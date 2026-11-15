/** Versioned SQL migrations. Applied in filename order, once, transactionally. */
import fs from "node:fs";
import path from "node:path";
import { withClient } from "./client";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "migrations");

export async function runMigrations(): Promise<string[]> {
  const applied: string[] = [];
  await withClient(async (c) => {
    await c.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of files) {
      const done = await c.query("SELECT 1 FROM schema_migrations WHERE name = $1", [file]);
      if (done.rowCount && done.rowCount > 0) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      await c.query("BEGIN");
      try {
        await c.query(sql);
        await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await c.query("COMMIT");
        applied.push(file);
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw new Error(`Migration ${file} failed: ${String(e)}`);
      }
    }
  });
  return applied;
}

export async function migrationStatus(): Promise<{ name: string; applied: boolean }[]> {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const rows = await withClient(async (c) =>
    c.query<{ name: string }>("SELECT name FROM schema_migrations"),
  );
  const applied = new Set(rows.rows.map((r) => r.name));
  return files.map((f) => ({ name: f, applied: applied.has(f) }));
}
