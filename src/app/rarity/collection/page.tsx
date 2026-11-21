import Link from "next/link";
import { cookies } from "next/headers";
import { guestIdFromCookie } from "@/server/services/guests-server";
import { listCollection } from "@/server/services/collection";
import CollectionList from "@/components/CollectionList";
import { PixelSprite } from "@/components/PixelArt";
import { SPRITES } from "@/lib/pixel-sprites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your collection" };

export default async function CollectionPage() {
  const jar = await cookies();
  const gid = await guestIdFromCookie(jar);
  const items = gid ? await listCollection(gid) : [];
  return (
    <div>
      <header className="hero collection-hero">
        <PixelSprite sprite={SPRITES.chest} size={48} className="collection-icon" />
        <p className="puzzle-chip">{items.length} {items.length === 1 ? "find" : "finds"} logged</p>
        <h1>Your Find Chest</h1>
        <p className="muted">Deep cuts and Top finds from completed runs. Private to this browser.</p>
      </header>
      {items.length === 0 ? (
        <div className="card collection-empty">
          <h2>Chest locked</h2>
          <p>
            Answers scored <strong>Deep cut</strong> or{" "}
            <strong>Top find</strong> in completed runs unlock it, one find at a time.
          </p>
          <p><Link className="btn primary" href="/rarity">Play today&rsquo;s Rarity</Link></p>
        </div>
      ) : (
        <CollectionList items={items} />
      )}
    </div>
  );
}
