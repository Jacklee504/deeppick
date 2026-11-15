import crypto from "node:crypto";

export function newUuid(): string {
  return crypto.randomUUID();
}

export function newToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("base64url"); // opaque, unguessable
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** HMAC key registry, versioned by key ID so signed payloads can outlive an
 *  APP_SECRET rotation (QUESTIONS.md E.41). Set APP_SECRET_PREVIOUS during a
 *  rotation window: new tokens are signed with the current key, old tokens
 *  keep verifying until they expire naturally. Key IDs are derived from the
 *  secret material (never sent in any payload other than the token prefix,
 *  which is a non-reversible 6-hex-char fingerprint). */
function currentSecret(): string {
  return process.env.APP_SECRET ?? "insecure-local-dev-secret-change-me";
}

function keyIdOf(secret: string): string {
  return sha256Hex(secret).slice(0, 6);
}

function hmacKeys(): { kid: string; secret: string }[] {
  const current = currentSecret();
  const keys = [{ kid: keyIdOf(current), secret: current }];
  const previous = process.env.APP_SECRET_PREVIOUS;
  if (previous && previous !== current) {
    keys.push({ kid: keyIdOf(previous), secret: previous });
  }
  return keys;
}

/** Short-lived HMAC-signed candidate token for the typo-confirm flow.
 *  Format: `<keyId>.<body>.<mac>`; legacy `<body>.<mac>` tokens still verify. */
export function signPayload(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const { kid, secret } = hmacKeys()[0]!;
  const mac = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${kid}.${body}.${mac}`;
}

export function verifyPayload<T extends object>(
  token: string,
  expected: Partial<Record<keyof T, unknown>>,
  nowMs: number = Date.now(),
): (T & { exp: number }) | null {
  const parts = token.split(".");
  if (parts.length !== 2 && parts.length !== 3) return null;
  const [kidOrBody, bodyOrMac, macOrNull] = parts as [string, string, string?];

  const candidates: { kid: string | null; body: string; mac: string }[] =
    macOrNull !== undefined
      ? [{ kid: kidOrBody, body: bodyOrMac, mac: macOrNull }]
      : hmacKeys().map((k) => ({ kid: null, body: kidOrBody, mac: bodyOrMac }));

  for (const { kid, body, mac } of candidates) {
    if (kid !== null) {
      const key = hmacKeys().find((k) => k.kid === kid);
      if (!key) continue; // unknown key id: treat as invalid, try nothing else
      const check = crypto.createHmac("sha256", key.secret).update(body).digest("base64url");
      const a = Buffer.from(mac);
      const b = Buffer.from(check);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const parsed = parseBody<T>(body, expected, nowMs);
      if (parsed) return parsed;
      return null; // MAC valid but payload stale/invalid — no point retrying other keys
    }
    // Legacy two-part token: try every known key's secret directly.
    for (const k of hmacKeys()) {
      const check = crypto.createHmac("sha256", k.secret).update(body).digest("base64url");
      const a = Buffer.from(mac);
      const b = Buffer.from(check);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const parsed = parseBody<T>(body, expected, nowMs);
        if (parsed) return parsed;
        return null;
      }
    }
  }
  return null;
}

function parseBody<T extends object>(
  body: string,
  expected: Partial<Record<keyof T, unknown>>,
  nowMs: number,
): (T & { exp: number }) | null {
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    for (const [k, v] of Object.entries(expected)) {
      if (k === "exp") continue;
      if ((parsed as Record<string, unknown>)[k] !== v) return null;
    }
    if (typeof parsed.exp !== "number" || parsed.exp < nowMs) return null;
    return parsed as T & { exp: number };
  } catch {
    return null;
  }
}
