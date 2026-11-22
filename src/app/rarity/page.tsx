import RarityGame from "@/components/RarityGame";
import { getClock } from "@/domain/clock";
import { dailyExpeditionHref } from "@/lib/expedition";

export const dynamic = "force-dynamic";
export const metadata = { title: "Daily Dig", description: "Find the rarer correct answers in five ranked trivia prompts. New puzzle at midnight UTC." };

export default function RarityPage() {
  return <RarityGame dailyDescentHref={dailyExpeditionHref(getClock()())} />;
}
