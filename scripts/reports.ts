/** Editorial reports CLI (owner workflow for content reports). */
import { stopDb } from "../src/server/db/client";
import { listReports, setReportStatus } from "../src/server/services/reports";

async function main() {
  const cmd = process.argv[2] ?? "list";
  if (cmd === "list") {
    const reports = await listReports();
    for (const r of reports) {
      console.log(`[${r.status}] ${r.id}\n  revision ${r.revisionId}\n  answer: ${r.proposedAnswer}\n  reason: ${r.reason}\n  url: ${r.supportingUrl ?? "—"}\n  at: ${r.createdAt}`);
    }
    if (!reports.length) console.log("No reports.");
  } else if (cmd === "set") {
    const id = process.argv[3];
    const status = process.argv[4];
    if (!id || !status) {
      console.error("Usage: tsx scripts/reports.ts set <id> <new|reviewed|accepted|rejected>");
      process.exit(1);
    }
    const ok = await setReportStatus(id, status);
    console.log(ok ? "Updated." : "Report not found.");
  }
  await stopDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
