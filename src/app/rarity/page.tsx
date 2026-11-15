import RarityGame from "@/components/RarityGame";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rarity — daily", description: "Play today's Rarity daily: five prompts, one correct answer each." };

export default function RarityPage() {
  return <RarityGame />;
}
