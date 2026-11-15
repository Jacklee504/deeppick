/** Read-only guest resolution for server components (cannot set cookies). */
import { sha256Hex } from "../crypto";
import { withClient } from "../db/client";
import { config } from "../env";

export async function guestIdFromCookie(jar: {
  get: (name: string) => { value: string } | undefined;
}): Promise<string | null> {
  const token = jar.get(config.guestCookie)?.value;
  if (!token) return null;
  return withClient(async (c) => {
    const r = await c.query<{ id: string }>("SELECT id FROM guests WHERE token_hash = $1", [sha256Hex(token)]);
    return r.rows[0]?.id ?? null;
  });
}
