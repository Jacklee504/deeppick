"use client";

import { useEffect, useState } from "react";

/** Live countdown to the next 00:00 UTC reset, shown in the viewer's timezone. */
export default function Countdown({ toIso, compact }: { toIso: string; compact?: boolean }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const target = new Date(toIso).getTime();
    const tick = () => setLeft(Math.max(0, target - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [toIso]);
  if (left === null) return <span className="countdown">—</span>;
  const h = Math.floor(left / 3600_000);
  const m = Math.floor((left % 3600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="countdown" suppressHydrationWarning>
      {compact ? `${h}h ${pad(m)}m` : `${pad(h)}:${pad(m)}:${pad(s)}`}
    </span>
  );
}
