/**
 * Owner CLI: grant / extend / revoke the Deep Pick+ entitlement.
 *
 *   tsx scripts/grant-plus.ts <guestId> [--days N] [--source s] [--revoke]
 *
 * No --days (or 0) grants lifetime. Use `--days` for a time-boxed comp.
 * Guest ids are the internal uuids (see the guests table); share tokens and
 * cookies never expose them, so look them up in the database first.
 */
import { getPool, stopDb } from "../src/server/db/client";
import { grantPlus, revokePlus, hasPlus } from "../src/server/services/entitlements";

async function main() {
  const args = process.argv.slice(2);
  const guestId = args.find((a) => !a.startsWith("--"));
  if (!guestId || !/^[0-9a-f-]{36}$/i.test(guestId)) {
    console.error("usage: tsx scripts/grant-plus.ts <guestId> [--days N] [--source s] [--revoke]");
    process.exitCode = 1;
    return;
  }
  const days = (() => {
    const i = args.indexOf("--days");
    return i >= 0 ? Number(args[i + 1] ?? 0) || 0 : 0;
  })();
  const source = (() => {
    const i = args.indexOf("--source");
    return i >= 0 ? (args[i + 1] ?? "manual") : "manual";
  })();
  const pool = await getPool();
  try {
    const exists = await pool.query("SELECT 1 FROM guests WHERE id = $1", [guestId]);
    if (exists.rows.length === 0) {
      console.error(`No guest ${guestId}.`);
      process.exitCode = 1;
      return;
    }
    if (args.includes("--revoke")) {
      await revokePlus(guestId);
      console.log(`Plus revoked for ${guestId}.`);
      return;
    }
    const r = await grantPlus(guestId, { days, source });
    const active = await hasPlus(guestId);
    console.log(
      `Plus ${r.granted ? "granted" : "already credited"} for ${guestId}: ` +
        `${r.expiresAt ? `expires ${r.expiresAt.toISOString()}` : "lifetime"} ` +
        `(active=${active}, source=${source}).`,
    );
  } finally {
    await stopDb();
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
