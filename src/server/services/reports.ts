/** Content reports: private to editorial operators, abuse-limited. */
import crypto from "node:crypto";
import { withClient } from "../db/client";

export const REPORT_KINDS = ["missing_answer", "wrong_match", "other"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const REPORT_STATUSES = ["new", "reviewed", "accepted", "rejected"] as const;
type ReportStatus = (typeof REPORT_STATUSES)[number];

export type ReportInput = {
  revisionId: string;
  proposedAnswer: string;
  reason: string;
  supportingUrl?: string;
  kind: ReportKind;
  matchedAnswer?: string;
};

export function validateReport(body: unknown): { ok: true; report: ReportInput } | { ok: false; message: string } {
  const fields = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const { revisionId } = fields;
  const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
  const proposedAnswer = text(fields.proposedAnswer);
  const reason = text(fields.reason);
  const supportingUrl = text(fields.supportingUrl);
  const matchedAnswer = text(fields.matchedAnswer);
  const kind = fields.kind === undefined ? "other" : REPORT_KINDS.find((item) => item === fields.kind);
  if (typeof revisionId !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(revisionId)) {
    return { ok: false, message: "Choose a round before sending a report." };
  }
  if (!kind) return { ok: false, message: "Choose the type of correction." };
  if (!proposedAnswer || proposedAnswer.length > 120 || !reason || reason.length > 500) {
    return { ok: false, message: "Enter a term of up to 120 characters and a reason of up to 500 characters." };
  }
  if (supportingUrl && (supportingUrl.length > 500 || !["https:", "http:"].includes(URL.parse(supportingUrl)?.protocol ?? ""))) {
    return { ok: false, message: "Enter a complete HTTP or HTTPS supporting link." };
  }
  if (kind === "wrong_match" && (!matchedAnswer || matchedAnswer.length > 120)) {
    return { ok: false, message: "Enter the answer Deep Pick showed, up to 120 characters." };
  }
  return {
    ok: true,
    report: { revisionId, proposedAnswer, reason, supportingUrl: supportingUrl || undefined,
      kind, matchedAnswer: kind === "wrong_match" ? matchedAnswer : undefined },
  };
}

export async function createReport(body: unknown): Promise<{ ok: true } | { ok: false; message: string }> {
  const validated = validateReport(body);
  if (!validated.ok) return validated;
  const input = validated.report;
  return withClient(async (c) => {
    const inserted = await c.query(
      `INSERT INTO content_reports (id, revision_id, proposed_answer, reason, supporting_url, kind, matched_answer)
       SELECT $1, id, $3, $4, $5, $6, $7 FROM prompt_revisions WHERE id = $2`,
      [crypto.randomUUID(), input.revisionId, input.proposedAnswer, input.reason,
        input.supportingUrl ?? null, input.kind, input.matchedAnswer ?? null],
    );
    return inserted.rowCount === 1 ? { ok: true } : { ok: false, message: "That round could not be found." };
  });
}

export async function listReports() {
  return withClient(async (c) =>
    c
      .query<{
        id: string;
        revision_id: string;
        prompt_text: string;
        scope_note: string;
        revision: number;
        proposed_answer: string;
        kind: ReportKind;
        matched_answer: string | null;
        reason: string;
        supporting_url: string | null;
        created_at: Date;
        status: string;
      }>(
        `SELECT r.id, r.revision_id, p.prompt_text, p.scope_note, p.revision,
                r.proposed_answer, r.kind, r.matched_answer, r.reason, r.supporting_url, r.created_at, r.status
         FROM content_reports r JOIN prompt_revisions p ON p.id = r.revision_id
         ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
                  r.created_at DESC LIMIT 200`,
      )
      .then((r) =>
        r.rows.map((x) => ({
          id: x.id,
          revisionId: x.revision_id,
          prompt: x.prompt_text,
          scope: x.scope_note,
          revision: x.revision,
          proposedAnswer: x.proposed_answer,
          kind: x.kind,
          matchedAnswer: x.matched_answer,
          reason: x.reason,
          supportingUrl: x.supporting_url,
          createdAt: x.created_at.toISOString(),
          status: x.status,
        })),
      ),
  );
}

export async function reportQuality() {
  return withClient(async (c) => {
    const { rows } = await c.query<{ kind: ReportKind; reviewed: string; confirmed: string }>(
      `SELECT kind, count(*) AS reviewed, count(*) FILTER (WHERE status = 'accepted') AS confirmed
       FROM content_reports
       WHERE kind IN ('missing_answer', 'wrong_match') AND status IN ('accepted', 'rejected')
       GROUP BY kind`,
    );
    return (["missing_answer", "wrong_match"] as const).map((kind) => {
      const row = rows.find((item) => item.kind === kind);
      return { kind, reviewed: Number(row?.reviewed ?? 0), confirmed: Number(row?.confirmed ?? 0) };
    });
  });
}

/** Independent editorial samples from playtests, without production guess logging. */
export function sampleQuality(sample: unknown) {
  const fields = sample && typeof sample === "object" ? sample as Record<string, unknown> : {};
  function count(values: unknown, field: string, errorValue: boolean) {
    if (!Array.isArray(values)) throw new Error(`Expected an array of reviewed ${field} cases.`);
    let errors = 0;
    for (const entry of values) {
      const outcome: unknown = entry && typeof entry === "object" ? entry[field] : undefined;
      if (typeof outcome !== "boolean") throw new Error(`Every reviewed case needs a boolean ${field}.`);
      if (outcome === errorValue) errors += 1;
    }
    return { reviewed: values.length, errors };
  }
  return {
    rejections: count(fields.rejections, "qualifies", true),
    acceptedMatches: count(fields.acceptedMatches, "correctEntity", false),
  };
}

export async function setReportStatus(id: string, status: ReportStatus): Promise<boolean> {
  return withClient(async (c) => {
    const r = await c.query("UPDATE content_reports SET status = $1 WHERE id = $2", [status, id]);
    return (r.rowCount ?? 0) > 0;
  });
}
