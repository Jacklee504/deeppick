/** Content reports: private to editorial operators, abuse-limited. */
import crypto from "node:crypto";
import { withClient } from "../db/client";

export type ReportInput = {
  revisionId: string;
  proposedAnswer: string;
  reason: string;
  supportingUrl?: string;
};

export async function createReport(input: ReportInput): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!input.proposedAnswer.trim() || !input.reason.trim()) {
    return { ok: false, message: "Answer and reason are required." };
  }
  await withClient(async (c) => {
    await c.query(
      `INSERT INTO content_reports (id, revision_id, proposed_answer, reason, supporting_url)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), input.revisionId, input.proposedAnswer.trim(), input.reason.trim(), input.supportingUrl?.trim() || null],
    );
  });
  return { ok: true };
}

export async function listReports(): Promise<
  { id: string; revisionId: string; proposedAnswer: string; reason: string; supportingUrl: string | null; createdAt: string; status: string }[]
> {
  return withClient(async (c) =>
    c
      .query<{
        id: string;
        revision_id: string;
        proposed_answer: string;
        reason: string;
        supporting_url: string | null;
        created_at: Date;
        status: string;
      }>(
        `SELECT id, revision_id, proposed_answer, reason, supporting_url, created_at, status
         FROM content_reports ORDER BY created_at DESC LIMIT 200`,
      )
      .then((r) =>
        r.rows.map((x) => ({
          id: x.id,
          revisionId: x.revision_id,
          proposedAnswer: x.proposed_answer,
          reason: x.reason,
          supportingUrl: x.supporting_url,
          createdAt: x.created_at.toISOString(),
          status: x.status,
        })),
      ),
  );
}

export async function setReportStatus(id: string, status: string): Promise<boolean> {
  return withClient(async (c) => {
    const r = await c.query("UPDATE content_reports SET status = $1 WHERE id = $2", [status, id]);
    return (r.rowCount ?? 0) > 0;
  });
}
