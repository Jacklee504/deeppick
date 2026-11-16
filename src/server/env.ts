/**
 * Central runtime configuration. Secrets come from the environment; dev/test
 * fallbacks are insecure and refused in production.
 */

function requireSecret(): string {
  const secret = process.env.APP_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("APP_SECRET (>=16 chars) is required in production.");
  }
  // Dev/test only. Never used in production.
  return "insecure-local-dev-secret-change-me";
}

export const config = {
  appName: process.env.APP_NAME ?? "Deep Pick",
  guestCookie: process.env.GUEST_COOKIE_NAME ?? "deeppick_guest",
  appSecret: requireSecret(),
  roundMs: Number(process.env.ROUND_MS ?? 25_000), // each armed Rarity round lasts 25s
  dailyFinishWindowMs: Number(process.env.DAILY_FINISH_WINDOW_MS ?? 30 * 60_000), // 30 min past date end
  maxUnrecognizedPerRound: 3,
  maxSuggestionsPerRound: 2,
  inputCapCodePoints: 120,
  suggestionMinKeyChars: 5,
  db: {
    url: process.env.DATABASE_URL,
    port: Number(process.env.LOCAL_DB_PORT ?? 5433),
    dataDir: process.env.LOCAL_DB_DIR ?? ".localdb/pgdata",
    name: process.env.LOCAL_DB_NAME ?? "deeppick",
  },
} as const;

export type AppConfig = typeof config;
