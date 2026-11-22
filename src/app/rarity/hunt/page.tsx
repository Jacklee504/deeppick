import type { Metadata } from "next";
import RelicHunt from "@/components/RelicHunt";
import { getClock, utcDate } from "@/domain/clock";
import { PRACTICE_SETS } from "@/lib/practice-sets";

const description = "Bank a correct answer or risk it on a rarer one. Explore six trivia sites and collect their relics.";

export const metadata: Metadata = {
  title: "Relic Hunt",
  description,
  openGraph: { title: "Relic Hunt · Deep Pick", description, type: "website" },
  twitter: { title: "Relic Hunt · Deep Pick", description, card: "summary_large_image" },
};

export default async function HuntPage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string | string[]; target?: string | string[] }>;
}) {
  const { site, target } = await searchParams;
  const targetScore = typeof target === "string" && /^\d{1,4}$/.test(target) ? Number(target) : undefined;
  const initialSite = typeof site === "string" ? site : undefined;
  const now = getClock()();
  const dailySite = PRACTICE_SETS[Math.floor(now.getTime() / 86_400_000) % PRACTICE_SETS.length]!.id;
  return <RelicHunt key={JSON.stringify([initialSite, targetScore])} initialSite={initialSite} targetScore={targetScore} dailySite={dailySite} date={utcDate(now)} />;
}
