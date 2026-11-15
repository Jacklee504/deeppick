import RarityGame from "@/components/RarityGame";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rarity archive" };

export default async function ArchiveDate({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return <p className="card">Unknown archive date.</p>;
  }
  return <RarityGame date={date} archiveMode />;
}
