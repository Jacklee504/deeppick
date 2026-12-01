/** Editorial reports CLI (owner workflow for content reports). */
import { readFileSync } from "node:fs";
import { stopDb } from "../src/server/db/client";
import { listReports, reportQuality, REPORT_STATUSES, sampleQuality, setReportStatus } from "../src/server/services/reports";

function printRate(label: string, count: number, reviewed: number) {
  const rate = reviewed ? `${count}/${reviewed} (${Math.round(100 * count / reviewed)}%)` : "no reviewed cases";
  console.log(`${label}: ${rate}`);
}

async function main() {
  const cmd = process.argv[2] ?? "list";
  if (cmd === "list") {
    const reports = await listReports();
    for (const r of reports) {
      console.log(`[${r.status}] ${r.id} (${r.kind})\n  revision ${r.revision} (${r.revisionId})\n  prompt: ${r.prompt}\n  scope: ${r.scope}\n  term: ${r.proposedAnswer}\n  matched answer: ${r.matchedAnswer ?? "none supplied"}\n  reason: ${r.reason}\n  url: ${r.supportingUrl ?? "none supplied"}\n  at: ${r.createdAt}`);
    }
    if (!reports.length) console.log("No reports.");
  } else if (cmd === "set") {
    const id = process.argv[3];
    const status = REPORT_STATUSES.find((item) => item === process.argv[4]);
    if (!id || !status) {
      console.error("Usage: tsx scripts/reports.ts set <id> <new|reviewed|accepted|rejected>");
      process.exit(1);
    }
    const ok = await setReportStatus(id, status);
    console.log(ok ? "Updated." : "Report not found.");
  } else if (cmd === "quality") {
    for (const { kind, reviewed, confirmed } of await reportQuality()) {
      const label = kind === "missing_answer" ? "Valid answers among resolved rejection reports" : "Wrong entities among resolved match reports";
      printRate(label, confirmed, reviewed);
    }
  } else if (cmd === "audit" && process.argv[3]) {
    const sample = sampleQuality(JSON.parse(readFileSync(process.argv[3], "utf8")));
    printRate("Valid answers among sampled rejections", sample.rejections.errors, sample.rejections.reviewed);
    printRate("Wrong entities among sampled accepted inputs", sample.acceptedMatches.errors, sample.acceptedMatches.reviewed);
  } else {
    console.error("Usage: tsx scripts/reports.ts <list|set|quality|audit sample.json>");
    process.exitCode = 1;
  }
  await stopDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
