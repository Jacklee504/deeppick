import crypto from "node:crypto";

/** RFC 4122 name-based UUID v5 without external deps. */
export function uuidv5(name: string, namespace: string): string {
  const nsBytes = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const hash = crypto.createHash("sha1").update(nsBytes).update(name, "utf8").digest();
  const bytes = Buffer.from(hash.slice(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const NS = uuidv5("deeppick.local", "00000000-0000-0000-0000-000000000000");
export function stableId(kind: string, ...parts: string[]): string {
  return uuidv5(kind + ":" + parts.join("|"), NS);
}
