/** Local database lifecycle: start/stop embedded Postgres, run migrations. */
import { getPool, stopDb } from "../src/server/db/client";
import { runMigrations, migrationStatus } from "../src/server/db/migrate";

const cmd = process.argv[2] ?? "start";

async function main() {
  if (cmd === "stop") {
    await stopDb();
    console.log("Stopped (if owned by this process).");
    return;
  }
  if (cmd === "migrate" || cmd === "start") {
    await getPool();
    const applied = await runMigrations();
    const status = await migrationStatus();
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Migrations up to date.");
    for (const s of status) console.log(`  [${s.applied ? "x" : " "}] ${s.name}`);
    if (cmd === "start") {
      console.log("Local database ready (migrated). Server processes start it on demand.");
    }
    await stopDb();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
