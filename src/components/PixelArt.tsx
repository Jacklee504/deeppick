"use client";

/**
 * Pixel-art system: hand-drawn sprite matrices rendered as crisp SVG rects,
 * multi-frame sprites, the tier gems, and the dig reveal (wind-up, strike,
 * crack, break, then a tier-specific flourish). Everything here is
 * decorative and aria-hidden unless it has a label; all motion is killed
 * under prefers-reduced-motion (globals.css), where the found item simply
 * appears in place.
 */
import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

import { SPRITES, C, type SpriteDef, type SpriteName } from "@/lib/pixel-sprites";
import { TIERS, tierInfo } from "@/lib/theme";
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

function Rects({ sprite, palette }: { sprite: SpriteDef; palette?: Record<string, string> }) {
  const rects = useMemo(() => buildRects(sprite, palette), [sprite, palette]);
  return (
    <>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} className={r.eye ? "px-eye" : undefined} />
      ))}
    </>
  );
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
  // Eyelid colour for the blink: the sprite's mid tone under any palette.
  const lid = palette?.M ?? sprite.map.M;
  return (
    <svg
      width={size}
      height={(size * h) / w}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      style={lid ? ({ "--lid": lid, ...style } as React.CSSProperties) : style}
      {...rest}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <Rects sprite={sprite} palette={palette} />
    </svg>
  );
}

/** Two-frame sprite (flame flicker, twinkle): the frames swap in hard steps.
 *  Under reduced motion only the first frame shows. */
export function AnimSprite({
  frames,
  size,
  palette,
  className,
  period = 600,
}: {
  frames: [SpriteDef, SpriteDef];
  size: number;
  palette?: Record<string, string>;
  className?: string;
  period?: number;
}) {
  const w = frames[0].rows[0]?.length ?? 1;
  const h = frames[0].rows.length;
  return (
    <svg
      width={size}
      height={(size * h) / w}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden
      focusable="false"
      style={{ "--pf-dur": `${period}ms` } as React.CSSProperties}
    >
      <g className="pf pf-a"><Rects sprite={frames[0]} palette={palette} /></g>
      <g className="pf pf-b"><Rects sprite={frames[1]} palette={palette} /></g>
    </svg>
  );
}

export function Flame({ size, className }: { size: number; className?: string }) {
  return <AnimSprite frames={[SPRITES.flame, SPRITES.flame2]} size={size} className={className} period={520} />;
}

/* ------------------------------------------------------------------ */
/* Tier art: one gem cut, recoloured per tier; pebble and crown at the */
/* two ends of the ladder.                                             */
/* ------------------------------------------------------------------ */

export const TIER_GEM: Record<string, Record<string, string>> = {
  Uncommon: { L: C.gemGreenLight, G: C.gemGreen, D: C.gemGreenDark },
  Rare: { L: C.gemBlueLight, G: C.gemBlue, D: C.gemBlueDark },
  "Deep cut": { L: C.gemPurpleLight, G: C.gemPurple, D: C.gemPurpleDark },
  "Top find": { L: C.goldLight, G: C.gold, D: C.goldMid },
};

/** The art for a tier: pebble, green, blue, purple gem, gold crown. A miss
 *  is a puff of dust. */
export function TierArt({
  tier,
  size,
  className,
  miss,
  style,
}: {
  tier?: string | null;
  size: number;
  className?: string;
  miss?: boolean;
  style?: React.CSSProperties;
}) {
  if (miss || !tier) return <PixelSprite sprite={SPRITES.missDust} size={size} className={className} style={style} />;
  if (tier === "Common") return <PixelSprite sprite={SPRITES.pebble} size={size} className={className} style={style} />;
  if (tier === "Top find") return <PixelSprite sprite={SPRITES.crown} size={Math.round(size * 1.12)} className={className} style={style} />;
  return <PixelSprite sprite={SPRITES.gem} size={size} palette={TIER_GEM[tier]} className={className} style={style} />;
}

/** Tier badge with a text label for every color. */
export function TierBadge({ tier, withArt }: { tier: string; withArt?: boolean }) {
  const info = tierInfo(tier);
  return (
    <span
      className="tier-badge"
      style={{ "--tier": info?.color ?? C.stoneDark, "--tier-light": info?.light ?? C.steelLight } as React.CSSProperties}
    >
      {withArt && <TierArt tier={tier} size={12} />}
      {tier}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Hero mascot scene: the pick, a gem half-buried in rock, sparks and a */
/* soft glow. Each part moves on its own beat; the pick takes a swing  */
/* every few seconds. Decorative only, frozen under reduced motion.    */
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
      ? TIER_GEM["Top find"]
      : tone === "dim"
        ? { L: C.dustLight, G: C.dust, D: C.dustDark }
        : undefined;
  return (
    <div
      className={`hero-art${tone === "dim" ? " hero-dim" : ""}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
      style={{ width: Math.round(size * 1.62), height: Math.round(size * 1.08) }}
    >
      <span className="hero-glow" />
      <PixelSprite sprite={SPRITES.rock} size={Math.round(size * 0.78)} className="hero-rock" />
      <PixelSprite sprite={SPRITES.gem} size={Math.round(size * 0.46)} palette={gemPalette} className="hero-gem" />
      <span className="hero-pick-wrap" style={{ width: Math.round(size * 0.84) }}>
        <PixelSprite sprite={SPRITES.pick} size={Math.round(size * 0.84)} className="hero-pick" />
      </span>
      <AnimSprite frames={[SPRITES.spark, SPRITES.spark2]} size={Math.round(size * 0.16)} className="hero-spark hero-spark-a" period={900} />
      <AnimSprite
        frames={[SPRITES.spark2, SPRITES.spark]}
        size={Math.round(size * 0.12)}
        palette={{ s: C.gold }}
        className="hero-spark hero-spark-b"
        period={1300}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Loading: the mascot chipping at a rock, not two anonymous blocks.   */
/* Shares the ready card's shape so the swap isn't a layout jump.      */
/* ------------------------------------------------------------------ */

export function LoadingCard({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="card loading-card" role="status">
      <div className="loading-art" aria-hidden="true">
        <PixelSprite sprite={SPRITES.rock} size={52} className="loading-rock" />
        <span className="loading-pick-wrap">
          <PixelSprite sprite={SPRITES.pick} size={46} className="loading-pick" />
        </span>
        <PixelSprite sprite={SPRITES.dust} size={18} className="loading-dust loading-dust-a" />
        <PixelSprite sprite={SPRITES.dust} size={13} className="loading-dust loading-dust-b" />
      </div>
      <p className="loading-text" aria-hidden="true">
        Digging up today&rsquo;s puzzle
      </p>
      <span className="loading-progress" aria-hidden="true">
        <i />
      </span>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tier ladder: the scoring table drawn as layers of depth.            */
/* ------------------------------------------------------------------ */

export function TierLadder({ compact }: { compact?: boolean }) {
  return (
    <ol className={`ladder${compact ? " ladder-compact" : ""}`} aria-label="Scoring tiers, shallowest to deepest">
      {TIERS.map((t) => (
        <li key={t.label} className="ladder-row" style={{ "--tier": t.color, "--tier-light": t.light } as React.CSSProperties}>
          <span className="ladder-art" aria-hidden="true">
            <TierArt tier={t.label} size={compact ? 18 : 22} />
          </span>
          <span className="ladder-name">{t.label}</span>
          {!compact && <span className="ladder-layer muted small">{t.layer}</span>}
          <span className="ladder-pts">{t.points}</span>
        </li>
      ))}
    </ol>
  );
}

/** Depth gauge for a reveal: five strata, the found layer lit. */
export function DepthGauge({ tier }: { tier?: string | null }) {
  const info = tierInfo(tier);
  const depth = info?.depth ?? 0;
  return (
    <div className="depth-gauge" aria-hidden="true">
      {TIERS.map((t) => (
        <span
          key={t.label}
          className={`depth-cell${t.depth <= depth ? " lit" : ""}${t.depth === depth ? " here" : ""}`}
          style={{ "--tier": t.color, "--i": t.depth - 1 } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reveal timing. The dig takes one strike for shallow finds and two   */
/* for the deep ones, so a rare answer *feels* rarer before you read   */
/* it. RarityGame reads the same numbers to delay the score count-up.  */
/* ------------------------------------------------------------------ */

export function revealTiming(tier: string | undefined, correct: boolean) {
  const depth = correct ? (tierInfo(tier)?.depth ?? 1) : 0;
  const strikes = depth >= 4 ? 2 : 1;
  const strikeMs = depth >= 5 ? 330 : 300;
  const impact = strikes * strikeMs + (depth >= 5 ? 160 : 60);
  return { strikes, strikeMs, impact, text: impact + 140, depth };
}

/* ------------------------------------------------------------------ */
/* Reveal effects: particle burst scaled by rarity tier.               */
/* ------------------------------------------------------------------ */

type FxKind = { sprite: SpriteName; palette?: Record<string, string>; size: number; weight: number };
type FxSpec = {
  count: number;
  kinds: FxKind[];
  minDist: number;
  maxDist: number;
  dur: [number, number];
};

const SHARDS: FxKind = { sprite: "shard", size: 9, weight: 2 };
const sparkIn = (color: string, size = 10, weight = 2): FxKind => ({ sprite: "spark", palette: { s: color }, size, weight });
const gemIn = (tier: string, size: number, weight: number): FxKind => ({ sprite: "gem", palette: TIER_GEM[tier], size, weight });

/** Per-tier burst specs: rarer = more particles, farther, fancier sprites. */
const TIER_FX: Record<string, FxSpec> = {
  Common: {
    count: 10,
    kinds: [SHARDS, { sprite: "dust", size: 12, weight: 1 }],
    minDist: 26, maxDist: 60, dur: [500, 800],
  },
  Uncommon: {
    count: 14,
    kinds: [SHARDS, sparkIn(C.gemGreen), { sprite: "block", palette: { X: C.gemGreenLight }, size: 5, weight: 1 }],
    minDist: 34, maxDist: 82, dur: [560, 900],
  },
  Rare: {
    count: 18,
    kinds: [SHARDS, sparkIn(C.gemBlueLight), gemIn("Rare", 11, 0.6), { sprite: "block", palette: { X: C.gemBlue }, size: 5, weight: 1 }],
    minDist: 44, maxDist: 104, dur: [620, 1000],
  },
  "Deep cut": {
    count: 24,
    kinds: [SHARDS, sparkIn(C.gemPurpleLight), gemIn("Deep cut", 12, 0.9), { sprite: "block", palette: { X: C.gemPurple }, size: 6, weight: 1 }],
    minDist: 54, maxDist: 124, dur: [680, 1120],
  },
  "Top find": {
    count: 32,
    kinds: [SHARDS, sparkIn(C.gold), { sprite: "star", size: 12, weight: 1.4 }, gemIn("Top find", 13, 0.8)],
    minDist: 64, maxDist: 150, dur: [760, 1300],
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

function burst(spec: FxSpec, rnd: () => number) {
  const pool: FxKind[] = [];
  for (const k of spec.kinds) {
    const n = Math.max(1, Math.round(k.weight * 4));
    for (let i = 0; i < n; i++) pool.push(k);
  }
  return Array.from({ length: spec.count }, (_, i) => {
    const kind = pool[Math.floor(rnd() * pool.length)]!;
    const angle = (i / spec.count) * Math.PI * 2 + rnd() * 0.7;
    const dist = spec.minDist + rnd() * (spec.maxDist - spec.minDist);
    return {
      kind,
      dx: Math.cos(angle) * dist,
      // Bias upward a little: debris thrown out of a hole, not a ring.
      dy: Math.sin(angle) * dist * 0.7 - dist * 0.18,
      delay: Math.round(rnd() * 110),
      dur: Math.round(spec.dur[0] + rnd() * (spec.dur[1] - spec.dur[0])),
      spin: Math.round((rnd() - 0.5) * 360),
      key: i,
    };
  });
}

function Particles({ items, origin }: { items: ReturnType<typeof burst>; origin?: { x: number; y: number } }) {
  return (
    <>
      {items.map((p) => (
        <span
          key={p.key}
          className="fx-p"
          style={
            {
              ...(origin ? { left: `${origin.x.toFixed(0)}px`, top: `${origin.y.toFixed(0)}px` } : null),
              "--dx": `${p.dx.toFixed(1)}px`,
              "--dy": `${p.dy.toFixed(1)}px`,
              "--dd": `${p.delay}ms`,
              "--dur": `${p.dur}ms`,
              "--spin": `${p.spin}deg`,
            } as React.CSSProperties
          }
        >
          <PixelSprite sprite={SPRITES[p.kind.sprite]} size={p.kind.size} palette={p.kind.palette} />
        </span>
      ))}
    </>
  );
}

/**
 * The particle layer, positioned over the dig scene. A Top find also opens
 * a full-viewport shower, portalled to document.body so ancestor
 * transforms (screen shake) can't contain it.
 */
export function RevealFx({
  tier,
  correct,
  seed,
  delayMs = 0,
}: {
  tier?: string;
  correct: boolean;
  seed: string;
  /** Hold the burst until the rock breaks. */
  delayMs?: number;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const top = correct && tier === "Top find";
  useLayoutEffect(() => {
    if (!top) return;
    const el = rootRef.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    setAnchor({ x: b.left + b.width / 2, y: b.top + b.height * 0.55 });
  }, [top, seed]);

  const particles = useMemo(() => {
    const rnd = mulberry32(hashSeed(seed));
    const spec: FxSpec = correct
      ? (TIER_FX[tier ?? ""] ?? TIER_FX.Common!)
      : { count: 9, kinds: [SHARDS, { sprite: "missDust", size: 12, weight: 1 }], minDist: 18, maxDist: 46, dur: [460, 760] };
    return burst(spec, rnd);
  }, [tier, correct, seed]);

  const overlay = useMemo(() => {
    if (!top) return null;
    const rnd = mulberry32(hashSeed(`overlay:${seed}`));
    return burst(
      {
        count: 26,
        kinds: [sparkIn(C.gold, 10, 1), { sprite: "star", size: 14, weight: 1 }, sparkIn(C.goldLight, 8, 1), gemIn("Top find", 12, 0.5)],
        minDist: 120,
        maxDist: 320,
        dur: [950, 1550],
      },
      rnd,
    );
  }, [top, seed]);

  return (
    <>
      <div className="fx-layer" aria-hidden="true" ref={rootRef} style={{ "--fx-delay": `${delayMs}ms` } as React.CSSProperties}>
        {top && <div className="fx-flash" />}
        <Particles items={particles} />
      </div>
      {overlay && anchor && typeof document !== "undefined" &&
        createPortal(
          <div className="fx-fixed" aria-hidden="true" style={{ "--fx-delay": `${delayMs}ms` } as React.CSSProperties}>
            <div className="fx-flash" />
            <Particles items={overlay} origin={anchor} />
          </div>,
          document.body,
        )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* The dig: the reveal's opening beat.                                  */
/*   anticipation  pick winds up (one swing, two for Deep cut and up)  */
/*   impact        rock shakes and cracks; the card shakes for deep    */
/*   payoff        rock bursts, the find pops out with its tier's      */
/*                 flourish (ring for Rare+, light rays for Top find)  */
/* With `instant` (reduced motion, or a reload restoring a reveal) the */
/* find is simply shown.                                               */
/* ------------------------------------------------------------------ */

export function DigScene({
  tier,
  correct,
  seed,
  instant,
}: {
  tier?: string;
  correct: boolean;
  seed: string;
  instant?: boolean;
}) {
  const t = revealTiming(tier, correct);
  const info = tierInfo(tier);
  const vars = {
    "--t-strike": `${t.strikeMs}ms`,
    "--t-impact": `${t.impact}ms`,
    "--strikes": t.strikes,
    "--tier": info?.color ?? C.dust,
    "--tier-light": info?.light ?? C.dustLight,
  } as React.CSSProperties;
  return (
    <div
      className={`dig-scene${instant ? " dig-instant" : ""} dig-d${t.depth}`}
      style={vars}
      aria-hidden="true"
    >
      {t.depth >= 5 && <span className="dig-rays" />}
      {t.depth >= 3 && <span className="dig-ring" />}
      <span className="dig-glow" />
      <span className="dig-item">
        <TierArt tier={correct ? tier : null} miss={!correct} size={correct ? (t.depth >= 4 ? 50 : 44) : 40} />
      </span>
      {!instant && (
        <>
          <span className="dig-rock">
            <PixelSprite sprite={SPRITES.rock} size={70} className="dig-rock-a" />
            <PixelSprite sprite={SPRITES.rockCracked} size={70} className="dig-rock-b" />
          </span>
          <span className="dig-pick">
            <PixelSprite sprite={SPRITES.pick} size={50} />
          </span>
          <RevealFx tier={tier} correct={correct} seed={seed} delayMs={t.impact} />
        </>
      )}
    </div>
  );
}

/** Tier → hero sprite (kept for callers that only need the art spec). */
export function tierSprite(tier?: string): { sprite: SpriteName; size: number; palette?: Record<string, string> } | null {
  switch (tier) {
    case "Top find":
      return { sprite: "crown", size: 30 };
    case "Deep cut":
    case "Rare":
    case "Uncommon":
      return { sprite: "gem", palette: TIER_GEM[tier], size: 24 };
    case "Common":
      return { sprite: "pebble", size: 24 };
    default:
      return null;
  }
}
