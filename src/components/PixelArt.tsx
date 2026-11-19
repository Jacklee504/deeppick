"use client";

/**
 * Pixel-art system: hand-drawn sprite matrices rendered as crisp SVG rects,
 * plus the tier-scaled reveal effects (dust → sparks → gems → shake + flash).
 * Everything is decorative and aria-hidden unless it has a label; all motion
 * is killed globally under prefers-reduced-motion (globals.css).
 */
import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

import { SPRITES, C, type SpriteDef, type SpriteName } from "@/lib/pixel-sprites";
export { SPRITES, C as PIXEL_PALETTE };
export type { SpriteDef, SpriteName };



function buildRects(s: SpriteDef, palette?: Record<string, string>) {
  const out: { x: number; y: number; w: number; fill: string; eye: boolean }[] = [];
  s.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === "." || ch === " ") {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      out.push({ x, y, w, fill: palette?.[ch] ?? s.map[ch] ?? "#f0f", eye: ch === "E" });
      x += w;
    }
  });
  return out;
}

export function PixelSprite({
  sprite,
  size,
  palette,
  className,
  style,
  label,
  ...rest
}: {
  sprite: SpriteDef;
  /** Width in CSS px; height follows the aspect ratio. */
  size: number;
  palette?: Record<string, string>;
  className?: string;
  style?: React.CSSProperties;
  label?: string;
  [key: string]: unknown;
}) {
  const w = sprite.rows[0]?.length ?? 1;
  const h = sprite.rows.length;
  const rects = useMemo(() => buildRects(sprite, palette), [sprite, palette]);
  return (
    <svg
      width={size}
      height={(size * h) / w}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      style={style}
      {...rest}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} className={r.eye ? "px-eye" : undefined} />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Hero mascot scene: the pick raised over a gem, with sparks and a    */
/* soft glow. Composed from sprites rather than one flat drawing so    */
/* each part can move on its own beat (pick bob, gem glint, twinkle).  */
/* Decorative only — aria-hidden, and frozen under reduced motion.     */
/* ------------------------------------------------------------------ */

export function HeroArt({
  size = 84,
  className,
  tone = "cyan",
}: {
  /** Pixel width of the pick; the scene scales from it. */
  size?: number;
  className?: string;
  /** Gem colour, so an error state can use a dimmer palette. */
  tone?: "cyan" | "gold" | "dim";
}) {
  const gemPalette =
    tone === "gold"
      ? { G: C.gold, L: "#fef3c7", D: C.goldMid }
      : tone === "dim"
        ? { G: C.dust, L: "#cbd5e1", D: C.dustDark }
        : undefined;
  return (
    <div
      className={`hero-art${className ? ` ${className}` : ""}`}
      aria-hidden="true"
      style={{ width: Math.round(size * 1.5), height: Math.round(size * 1.16) }}
    >
      <span className="hero-glow" />
      <PixelSprite sprite={SPRITES.pick} size={size} className="hero-pick" />
      <PixelSprite
        sprite={SPRITES.gem}
        size={Math.round(size * 0.56)}
        palette={gemPalette}
        className="hero-gem"
      />
      <PixelSprite sprite={SPRITES.spark} size={Math.round(size * 0.18)} className="hero-spark hero-spark-a" />
      <PixelSprite
        sprite={SPRITES.spark}
        size={Math.round(size * 0.12)}
        palette={{ s: C.gold }}
        className="hero-spark hero-spark-b"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reveal effects: particle burst scaled by rarity tier.               */
/* ------------------------------------------------------------------ */

type FxSpec = {
  count: number;
  kinds: { sprite: SpriteName; palette?: Record<string, string>; size: number; weight: number }[];
  minDist: number;
  maxDist: number;
  dur: [number, number];
};

const GOLD_SPARK = { sprite: "spark" as SpriteName, palette: { s: C.gold }, size: 10, weight: 1 };
const GOLD_STAR = { sprite: "star" as SpriteName, size: 12, weight: 1 };
const CYAN_GEM = { sprite: "gem" as SpriteName, size: 14, weight: 1 };

/** Per-tier burst specs: rarer = more particles, farther, fancier sprites. */
const TIER_FX: Record<string, FxSpec> = {
  Common: {
    count: 9,
    kinds: [
      { sprite: "dust", size: 12, weight: 1 },
      { sprite: "spark", palette: { s: C.gemGreen }, size: 8, weight: 1 },
    ],
    minDist: 24,
    maxDist: 56,
    dur: [550, 850],
  },
  Uncommon: {
    count: 13,
    kinds: [
      { sprite: "spark", palette: { s: "#7dd3fc" }, size: 10, weight: 2 },
      { sprite: "block", palette: { X: "#38bdf8" }, size: 6, weight: 1 },
    ],
    minDist: 34,
    maxDist: 78,
    dur: [600, 950],
  },
  Rare: {
    count: 17,
    kinds: [
      { sprite: "spark", palette: { s: C.gemPurpleLight }, size: 10, weight: 2 },
      { sprite: "block", palette: { X: C.gemPurpleDark }, size: 6, weight: 1 },
      { sprite: "gem", size: 12, weight: 0.4 },
    ],
    minDist: 44,
    maxDist: 96,
    dur: [650, 1050],
  },
  "Deep cut": {
    count: 22,
    kinds: [
      { sprite: "spark", palette: { s: C.gold }, size: 10, weight: 2 },
      { sprite: "block", palette: { X: C.goldMid }, size: 6, weight: 1 },
      { sprite: "gem", palette: { G: C.gold, L: "#fef3c7", D: C.goldMid }, size: 13, weight: 0.6 },
    ],
    minDist: 54,
    maxDist: 116,
    dur: [700, 1150],
  },
  "Top find": {
    count: 30,
    kinds: [GOLD_SPARK, GOLD_STAR, { ...CYAN_GEM, size: 14 }],
    minDist: 64,
    maxDist: 140,
    dur: [750, 1300],
  },
};

/* Deterministic PRNG so SSR/CSR agree and replays look identical. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The burst layer. Rendered inside `.reveal-card` (position: relative).
 * A Top find additionally opens a full-viewport celebration, portalled to
 * document.body so ancestor transforms (screen shake) can't contain it.
 * Purely decorative; hidden from AT and removed under reduced motion.
 */
export function RevealFx({ tier, correct, seed }: { tier?: string; correct: boolean; seed: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (!(correct && tier === "Top find")) return;
    const el = rootRef.current?.parentElement;
    if (!el) return;
    const b = el.getBoundingClientRect();
    setAnchor({ x: b.left + b.width / 2, y: b.top + b.height * 0.4 });
  }, [tier, correct, seed]);

  const particles = useMemo(() => {
    const rnd = mulberry32(hashSeed(seed));
    const spec: FxSpec = correct
      ? (TIER_FX[tier ?? ""] ?? TIER_FX.Common)
      : { count: 7, kinds: [{ sprite: "missDust", size: 12, weight: 1 }], minDist: 18, maxDist: 40, dur: [500, 800] };
    const kindPool: FxSpec["kinds"] = [];
    for (const k of spec.kinds) {
      const n = Math.max(1, Math.round(k.weight * 4));
      for (let i = 0; i < n; i++) kindPool.push(k);
    }
    const make = (count: number, min: number, max: number, durs: [number, number]) =>
      Array.from({ length: count }, (_, i) => {
        const kind = kindPool[Math.floor(rnd() * kindPool.length)]!;
        const angle = (i / count) * Math.PI * 2 + rnd() * 0.7;
        const dist = min + rnd() * (max - min);
        return {
          kind,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist * 0.72,
          delay: Math.round(rnd() * 120),
          dur: Math.round(durs[0] + rnd() * (durs[1] - durs[0])),
          key: i,
        };
      });
    return make(spec.count, spec.minDist, spec.maxDist, spec.dur);
  }, [tier, correct, seed]);

  /* Full-viewport sweep for the money moment: farther, longer, more of it. */
  const overlay = useMemo(() => {
    if (!(correct && tier === "Top find")) return null;
    const rnd = mulberry32(hashSeed(`overlay:${seed}`));
    const kinds: FxSpec["kinds"] = [GOLD_SPARK, GOLD_STAR, { sprite: "spark", palette: { s: "#fef3c7" }, size: 8, weight: 1 }];
    return Array.from({ length: 22 }, (_, i) => {
      const kind = kinds[i % kinds.length]!;
      const angle = (i / 22) * Math.PI * 2 + rnd() * 0.5;
      const dist = 110 + rnd() * 190;
      return {
        kind,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist * 0.6,
        delay: Math.round(rnd() * 160),
        dur: Math.round(900 + rnd() * 600),
        key: i,
      };
    });
  }, [tier, correct, seed]);

  const flash = correct && tier === "Top find";
  return (
    <>
      <div className="fx-layer" aria-hidden="true" ref={rootRef}>
        {flash && <div className="fx-flash" />}
        {particles.map((p) => (
          <span
            key={p.key}
            className="fx-p"
            style={
              {
                "--dx": `${p.dx.toFixed(1)}px`,
                "--dy": `${p.dy.toFixed(1)}px`,
                "--dd": `${p.delay}ms`,
                "--dur": `${p.dur}ms`,
              } as React.CSSProperties
            }
          >
            <PixelSprite sprite={SPRITES[p.kind.sprite]} size={p.kind.size} palette={p.kind.palette} />
          </span>
        ))}
      </div>
      {overlay && anchor && typeof document !== "undefined" &&
        createPortal(
          <div className="fx-fixed" aria-hidden="true">
            <div className="fx-flash" />
            {overlay.map((p) => (
              <span
                key={p.key}
                className="fx-p"
                style={
                  {
                    left: `${anchor.x.toFixed(0)}px`,
                    top: `${anchor.y.toFixed(0)}px`,
                    "--dx": `${p.dx.toFixed(1)}px`,
                    "--dy": `${p.dy.toFixed(1)}px`,
                    "--dd": `${p.delay}ms`,
                    "--dur": `${p.dur}ms`,
                  } as React.CSSProperties
                }
              >
                <PixelSprite sprite={SPRITES[p.kind.sprite]} size={p.kind.size} palette={p.kind.palette} />
              </span>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** Tier → hero sprite shown next to the revealed answer. */
export function tierSprite(tier?: string): { sprite: SpriteName; size: number; palette?: Record<string, string> } | null {
  switch (tier) {
    case "Top find":
      return { sprite: "crown", size: 30 };
    case "Deep cut":
      return { sprite: "gem", palette: { G: C.gold, L: "#fef3c7", D: C.goldMid }, size: 26 };
    case "Rare":
      return { sprite: "gem", size: 24 };
    case "Uncommon":
      return { sprite: "spark", palette: { s: "#7dd3fc" }, size: 22 };
    case "Common":
      return { sprite: "dust", size: 24 };
    default:
      return null;
  }
}
