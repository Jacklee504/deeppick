import type { Metadata } from "next";
import { randomBytes } from "node:crypto";
import Expedition from "@/components/Expedition";
import { EXPEDITION_MAX_SCORE } from "@/lib/expedition";

const description = "Six rooms, five torches. Dig for rare trivia answers, choose your route and get out with your loot.";

export const metadata: Metadata = {
  title: "Expedition",
  description,
  openGraph: { title: "Expedition · Deep Pick", description, type: "website" },
  twitter: { title: "Expedition · Deep Pick", description, card: "summary_large_image" },
};

export default async function ExpeditionPage({ searchParams }: { searchParams: Promise<{ seed?: string | string[]; target?: string | string[] }> }) {
  const { seed, target } = await searchParams;
  const shared = typeof seed === "string" && /^[a-z0-9]{6,20}$/i.test(seed);
  const initialSeed = shared ? seed : randomBytes(6).toString("hex");
  const score = typeof target === "string" && /^\d{1,4}$/.test(target) ? Number(target) : 0;
  const initialTarget = shared && score > 0 && score <= EXPEDITION_MAX_SCORE ? score : undefined;
  return <Expedition key={`${initialSeed}:${initialTarget ?? ""}`} initialSeed={initialSeed} initialTarget={initialTarget} />;
}
