import type { Metadata } from "next";
import RarityDuel from "@/components/RarityDuel";
import { getClock, utcDate } from "@/domain/clock";

export const dynamic = "force-dynamic";

const description = "Pass the phone and find the rarer answer. A six-round trivia duel for two players on one device.";

export const metadata: Metadata = {
  title: "Cave Duel",
  description,
  openGraph: { title: "Cave Duel · Deep Pick", description, type: "website" },
};

export default function DuelPage() {
  return <RarityDuel date={utcDate(getClock()())} />;
}
