import { NextRequest, NextResponse } from "next/server";

/** Rate limiting: fixed-window counters. Two stores:
 *  - in-memory (default, single node — local dev and tests)
 *  - PostgreSQL (`DK_LIMITER=db`): every instance of the deployment counts
 *    toward the same limit (A12/B3), backed by the rate_limit_counters table.
 *  A failed DB limiter falls back to in-memory rather than blocking players. */
const buckets = new Map<string, number[]>();

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (process.env.DK_LIMITER === "db") {
    try {
      return await dbRateLimit(key, limit, windowMs);
    } catch {
      // fall through to the in-memory limiter
    }
  }
  return memoryRateLimit(key, limit, windowMs);
}

async function dbRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const { withClient } = await import("./db/client");
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const allowed = await withClient(async (c) => {
    const r = await c.query<{ hits: string }>(
      `INSERT INTO rate_limit_counters (bucket_key, window_start, hits)
       VALUES ($1, $2, 1)
       ON CONFLICT (bucket_key, window_start)
       DO UPDATE SET hits = rate_limit_counters.hits + 1
       RETURNING hits`,
      [key, windowStart],
    );
    // Opportunistic cleanup of expired windows (keeps the table tiny).
    if (Number(r.rows[0]!.hits) % 50 === 0) {
      await c.query(`DELETE FROM rate_limit_counters WHERE window_start < now() - interval '1 hour'`);
    }
    return Number(r.rows[0]!.hits) <= limit;
  });
  return allowed;
}

function memoryRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    buckets.set(key, list);
    return false;
  }
  list.push(now);
  buckets.set(key, list);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.every((t) => now - t > windowMs)) buckets.delete(k);
  }
  return true;
}

/** Protect write routes against cross-origin submissions (same-origin check). */
export function isSameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site === "same-origin") return true;
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients; cookie+CSRF posture still applies
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export function jsonOk<T>(data: T, cookies?: { name: string; value: string; secure: boolean }) {
  const res = NextResponse.json({ ok: true, ...(data as object) });
  if (cookies) {
    res.cookies.set(cookies.name, cookies.value, {
      httpOnly: true,
      sameSite: "lax",
      secure: cookies.secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}

export function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export type TaggedFailure = { ok: false; status: number; code: string; message: string };
export function fail(status: number, code: string, message: string): TaggedFailure {
  return { ok: false, status, code, message };
}
