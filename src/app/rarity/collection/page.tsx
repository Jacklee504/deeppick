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
      <h1>Your collection</h1>
      <p className="muted">
        Deep cuts and Top finds you unlocked in completed runs. Private to this browser.
      </p>
      {items.length === 0 ? (
        <div className="card" style={{ textAlign: "center" }}>
          <div className="mascot-row" aria-hidden="true">
            <PixelSprite sprite={SPRITES.chest} size={44} className="mascot" />
          </div>
          <p>
            The chest is locked. Answers scored <strong>Deep cut</strong> or{" "}
            <strong>Top find</strong> in completed runs unlock it, one find at a time.
          </p>
          <p><Link className="btn primary" href="/rarity" role="button">Play today&rsquo;s Rarity</Link></p>
        </div>
      ) : (
        <CollectionList items={items} />
      )}
    </div>
  );
}
