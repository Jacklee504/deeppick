import type { Metadata } from "next";
import RarityDuel from "@/components/RarityDuel";

const description = "Pass the phone and find the rarer answer. A six-round trivia duel for two players on one device.";

export const metadata: Metadata = {
  title: "Rarity Duel",
  description,
  openGraph: { title: "Rarity Duel · Deep Pick", description, type: "website" },
};

export default function DuelPage() {
  return <RarityDuel />;
}
