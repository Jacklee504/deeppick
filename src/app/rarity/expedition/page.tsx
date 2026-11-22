import type { Metadata } from "next";
import { randomBytes } from "node:crypto";
import Expedition from "@/components/Expedition";
import { dailyExpeditionDate, DAILY_EXPEDITION_TARGET, EXPEDITION_MAX_SCORE, weeklyExpeditionDate, WEEKLY_EXPEDITION_TARGET } from "@/lib/expedition";

const description = "Six rooms, five torches. Dig for rare trivia answers, choose your route and get out with your loot.";

export const metadata: Metadata = {
  title: "The Descent",
  description,
  openGraph: { title: "The Descent · Deep Pick", description, type: "website" },
  twitter: { title: "The Descent · Deep Pick", description, card: "summary_large_image" },
};

export default async function ExpeditionPage({ searchParams }: { searchParams: Promise<{ seed?: string | string[]; target?: string | string[] }> }) {
  const { seed, target } = await searchParams;
  const shared = typeof seed === "string" && /^[a-z0-9]{6,20}$/i.test(seed);
  const initialSeed = shared ? seed : randomBytes(6).toString("hex");
  const score = typeof target === "string" && /^\d{1,4}$/.test(target) ? Number(target) : 0;
  const weekOf = weeklyExpeditionDate(initialSeed);
  const dayOf = dailyExpeditionDate(initialSeed);
  const datedTarget = weekOf ? WEEKLY_EXPEDITION_TARGET : dayOf ? DAILY_EXPEDITION_TARGET : undefined;
  const initialTarget = shared && score > 0 && score <= EXPEDITION_MAX_SCORE ? score : target === "0" ? undefined : datedTarget;
  return <Expedition key={`${initialSeed}:${initialTarget ?? ""}`} initialSeed={initialSeed} initialTarget={initialTarget} weekOf={weekOf} dayOf={dayOf} />;
}
