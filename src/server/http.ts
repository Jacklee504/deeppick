import { NextRequest, NextResponse } from "next/server";

/** Minimal rate limiting: sliding-window counters, in-memory (single node). */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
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
