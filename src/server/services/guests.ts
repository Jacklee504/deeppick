/**
 * Guest identity: an opaque random server-issued token in an HttpOnly,
 * SameSite=Lax cookie (Secure in production). History stays server-side.
 */
import crypto from "node:crypto";
import { sha256Hex, newToken } from "../crypto";
import { withClient } from "../db/client";
import { config } from "../env";

export type Guest = { id: string; token: string; isNew: boolean };

export async function ensureGuest(cookieToken?: string): Promise<Guest> {
  if (cookieToken) {
    const hash = sha256Hex(cookieToken);
    const found = await withClient((c) =>
      c.query<{ id: string }>("SELECT id FROM guests WHERE token_hash = $1", [hash]),
    );
    if (found.rows[0]) return { id: found.rows[0].id, token: cookieToken, isNew: false };
  }
  const token = newToken(32);
  const hash = sha256Hex(token);
  const inserted = await withClient((c) =>
    c.query<{ id: string }>(
      "INSERT INTO guests (id, token_hash) VALUES ($1, $2) RETURNING id",
      [crypto.randomUUID(), hash],
    ),
  );
  return { id: inserted.rows[0]!.id, token, isNew: true };
}
