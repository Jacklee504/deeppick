import { TIER_POINTS } from "@/domain/scoring";
import { addDays, utcDate } from "@/domain/clock";
import { normalize } from "@/domain/text";
import { DUEL_CONTENT_PACKS_V1, EXPEDITION_CONTENT_PACKS_V1, EXTRA_PRACTICE_PACKS_V1, FIRST_DIG_V1 } from "@/lib/dig-content-v1";
import { matchDigAnswer, type DigFind, type DigPrompt } from "@/lib/relic-hunt";

export const FULL_TORCH = 5;
export const EXPEDITION_BEST_KEY = "dk:expedition-best:v1";
export const WEEKLY_EXPEDITION_BESTS_KEY = "dk:expedition-weekly-bests:v1";
export const DAILY_EXPEDITION_BESTS_KEY = "dk:expedition-daily-bests:v1";
export const RISK_BONUS = 30;
export const WEEKLY_EXPEDITION_TARGET = 450;
export const DAILY_EXPEDITION_TARGET = 350;
const KEPT_MAP_BESTS = 26;

export function dailyExpeditionSeed(now: Date): string {
  return `day1${utcDate(now).replaceAll("-", "")}`;
}

export function dailyExpeditionDate(seed: string): string | undefined {
  const match = /^day1(\d{4})(\d{2})(\d{2})$/.exec(seed);
  if (!match) return;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const start = new Date(`${date}T00:00:00Z`);
  if (Number.isFinite(start.getTime()) && utcDate(start) === date) return date;
}

export function dailyExpeditionHref(now: Date): string {
  return `/rarity/expedition?seed=${dailyExpeditionSeed(now)}`;
}

export function weeklyExpeditionSeed(now: Date): string {
  const monday = addDays(utcDate(now), -((now.getUTCDay() + 6) % 7));
  return `week1${monday.replaceAll("-", "")}`;
}

export function weeklyExpeditionDate(seed: string): string | undefined {
  const match = /^week1(\d{4})(\d{2})(\d{2})$/.exec(seed);
  if (!match) return;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const start = new Date(`${date}T00:00:00Z`);
  if (start.getUTCDay() === 1 && utcDate(start) === date) return date;
}

export const EXPEDITION_DEPTHS = [
  ["mouth"], ["grotto", "fault"], ["camp"], ["bridge", "stair"], ["ruins"], ["vault"],
] as const;

export const EXPEDITION_MAX_SCORE = (EXPEDITION_DEPTHS.length + 1) * (TIER_POINTS.top_find + RISK_BONUS) + 80;

type ExpeditionBests = Record<string, number>;

export function readExpeditionBests(raw: string | null, dateForSeed: (seed: string) => string | undefined): ExpeditionBests {
  try {
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    const valid = Object.entries(saved).filter(([seed, score]) =>
      dateForSeed(seed) && typeof score === "number" && Number.isInteger(score) && score >= 0 && score <= EXPEDITION_MAX_SCORE,
    );
    return Object.fromEntries(valid.slice(-KEPT_MAP_BESTS));
  } catch {
    return {};
  }
}

export function readWeeklyExpeditionBests(raw: string | null): ExpeditionBests {
  return readExpeditionBests(raw, weeklyExpeditionDate);
}

export function recordExpeditionBest(bests: ExpeditionBests, seed: string, haul: number): ExpeditionBests {
  const scores = new Map(Object.entries(bests));
  scores.delete(seed);
  scores.set(seed, Math.max(haul, bests[seed] ?? 0));
  return Object.fromEntries([...scores].slice(-KEPT_MAP_BESTS));
}
export const recordWeeklyExpeditionBest = recordExpeditionBest;

export type RoomId = typeof EXPEDITION_DEPTHS[number][number];

export const EXPEDITION_ROOMS = {
  mouth: { title: "Cave Mouth", rule: "Find an answer to open the way.", penalty: 1, relight: 0, color: "#86dfc7" },
  grotto: { title: "Moss Grotto", rule: "Pack a find to relight one torch.", penalty: 1, relight: 1, color: "#9ddeb0" },
  fault: { title: "Crystal Fault", rule: "Pack a Rare or better find for 45 bonus points.", penalty: 1, relight: 0, color: "#ccb2ff" },
  camp: { title: "Old Camp", rule: "The lift here is your only chance to get out early.", penalty: 1, relight: 0, color: "#ffd692" },
  bridge: { title: "Ember Bridge", rule: "Every find brings 35 bonus points. Mistakes cost two torches.", penalty: 2, relight: 0, color: "#ffa680" },
  stair: { title: "Obsidian Stair", rule: "Pack a find to relight one torch.", penalty: 1, relight: 1, color: "#b1bcff" },
  ruins: { title: "Sunken Ruins", rule: "One last room before the Vault.", penalty: 1, relight: 0, color: "#92c8ff" },
  vault: { title: "The Vault", rule: "Every find and bonus here is worth double.", penalty: 1, relight: 0, color: "#ffd17d" },
} as const satisfies Record<RoomId, { title: string; rule: string; penalty: number; relight: number; color: string }>;

export type ExpeditionDeck = Record<RoomId, DigPrompt>;
export type ExpeditionEnd = "escaped" | "cashed-out" | "dark";
export type ExpeditionStep = {
  room: RoomId;
  outcome: "packed" | "deeper" | "lost" | "passed" | "dark";
  find?: DigFind;
  points: number;
  torchesSpent: number;
  relit?: number;
};

type ExpeditionPhase =
  | { kind: "answer"; rejected?: "new" | "repeat" }
  | { kind: "choice"; held: DigFind }
  | { kind: "risk"; held: DigFind }
  | { kind: "reveal" }
  | { kind: "route" }
  | { kind: "finish"; end: ExpeditionEnd };

export type ExpeditionRun = {
  seed: string;
  torch: number;
  room: RoomId;
  trail: ExpeditionStep[];
  rejected: string[];
  phase: ExpeditionPhase;
};

export type ExpeditionAction =
  | { type: "guess"; guess: string }
  | { type: "pack" | "risk" | "back" | "pass" | "continue" | "extract" }
  | { type: "enter"; room: RoomId };

// Every existing seed uses this pack order. Keep this bank separate from editable practice packs.
const mapPromptsV1 = [FIRST_DIG_V1, ...EXTRA_PRACTICE_PACKS_V1, ...DUEL_CONTENT_PACKS_V1, ...EXPEDITION_CONTENT_PACKS_V1]
  .flatMap(({ prompts }) => prompts);
const mapRoomsV1 = ["grotto", "fault", "camp", "bridge", "stair", "ruins", "vault"] as const satisfies readonly RoomId[];

// Keep the shuffle and assignment stable for seeds that have already been shared.
export function seededRandom(seed: string): () => number {
  let state = 2166136261;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shared seed locks the prompts at every possible stop, regardless of route. */
export function buildExpedition(seed: string): ExpeditionDeck {
  const random = seededRandom(seed);
  const entries = FIRST_DIG_V1.prompts;
  const entry = entries[Math.floor(random() * entries.length)]!;
  const pool = mapPromptsV1.filter(({ question }) => question !== entry.question);
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap]!, pool[index]!];
  }
  const categories = new Set([entry.category]);
  const assignments: [RoomId, DigPrompt][] = [["mouth", entry]];
  for (const room of mapRoomsV1) {
    const unseen = pool.findIndex(({ category }) => !categories.has(category));
    const [prompt] = pool.splice(Math.max(0, unseen), 1);
    categories.add(prompt!.category);
    assignments.push([room, prompt!]);
  }
  return Object.fromEntries(assignments) as ExpeditionDeck;
}

export function beginExpedition(seed: string): ExpeditionRun {
  return { seed, torch: FULL_TORCH, room: "mouth", trail: [], rejected: [], phase: { kind: "answer" } };
}

/** An optional route objective. It never alters the shared map or its score. */
export function expeditionContract(seed: string): readonly [RoomId, RoomId] {
  const draw = seededRandom(`survey/${seed}`);
  return [EXPEDITION_DEPTHS[1][draw() < 0.5 ? 0 : 1], EXPEDITION_DEPTHS[3][draw() < 0.5 ? 0 : 1]];
}

export function completedExpeditionContract(run: ExpeditionRun, stops: readonly RoomId[]): boolean {
  return run.phase.kind === "finish" && run.phase.end === "escaped" && stops.every((room) =>
    run.trail.some((step) => step.room === room && step.points > 0),
  );
}

export function expeditionDepth(room: RoomId): number {
  return EXPEDITION_DEPTHS.findIndex((rooms: readonly RoomId[]) => rooms.includes(room));
}

export function expeditionHaul({ trail }: ExpeditionRun): number {
  return trail.reduce((total, step) => total + step.points, 0);
}

export function expeditionValue(room: RoomId, find: DigFind, deeper = false): number {
  const base = TIER_POINTS[find.tier];
  let value = base + (deeper ? RISK_BONUS : 0);
  if (room === "fault" && base >= TIER_POINTS.rare) value += 45;
  if (room === "bridge") value += 35;
  if (room === "vault") value *= 2;
  return value;
}

function enterRoom(run: ExpeditionRun, room: RoomId): ExpeditionRun {
  return { ...run, room, rejected: [], phase: { kind: "answer" } };
}

function settle(run: ExpeditionRun, outcome: ExpeditionStep["outcome"], torch: number, find?: DigFind): ExpeditionRun {
  const packed = outcome === "packed" || outcome === "deeper";
  const points = packed && find ? expeditionValue(run.room, find, outcome === "deeper") : 0;
  const relit = packed ? Math.min(FULL_TORCH - torch, EXPEDITION_ROOMS[run.room].relight) : 0;
  const remaining = Math.max(0, torch);
  const torchesSpent = run.rejected.length * EXPEDITION_ROOMS[run.room].penalty + run.torch - remaining;
  const step: ExpeditionStep = { room: run.room, outcome, points, find, relit, torchesSpent };
  return {
    ...run,
    torch: remaining + relit,
    trail: [...run.trail, step],
    phase: torch > 0 ? { kind: "reveal" } : { kind: "finish", end: "dark" },
  };
}

export function playExpedition(run: ExpeditionRun, deck: ExpeditionDeck, action: ExpeditionAction): ExpeditionRun {
  const { phase, room, torch } = run;
  const penalty = EXPEDITION_ROOMS[room].penalty;

  switch (action.type) {
    case "guess": {
      if (phase.kind !== "answer" && phase.kind !== "risk") return run;
      const key = normalize(action.guess);
      if (!key) return run;
      const find = matchDigAnswer(deck[room], action.guess);
      if (phase.kind === "risk") {
        return find && TIER_POINTS[find.tier] > TIER_POINTS[phase.held.tier]
          ? settle(run, "deeper", torch, find)
          : settle(run, "lost", torch - penalty, find);
      }
      if (find) {
        return find.tier === "top_find" ? settle(run, "packed", torch, find) : { ...run, phase: { kind: "choice", held: find } };
      }
      if (run.rejected.includes(key)) return { ...run, phase: { kind: "answer", rejected: "repeat" } };
      return torch > penalty
        ? { ...run, torch: torch - penalty, rejected: [...run.rejected, key], phase: { kind: "answer", rejected: "new" } }
        : settle(run, "dark", 0);
    }
    case "pack":
      return phase.kind === "choice" ? settle(run, "packed", torch, phase.held) : run;
    case "risk":
      return phase.kind === "choice" ? { ...run, phase: { kind: "risk", held: phase.held } } : run;
    case "back":
      return phase.kind === "risk" ? { ...run, phase: { kind: "choice", held: phase.held } } : run;
    case "pass":
      return phase.kind === "answer" ? settle(run, "passed", torch - 1) : run;
    case "continue": {
      if (phase.kind !== "reveal") return run;
      const next = EXPEDITION_DEPTHS[expeditionDepth(room) + 1];
      if (!next) return { ...run, phase: { kind: "finish", end: "escaped" } };
      return next.length === 1 ? enterRoom(run, next[0]) : { ...run, phase: { kind: "route" } };
    }
    case "enter": {
      const next: readonly RoomId[] | undefined = EXPEDITION_DEPTHS[expeditionDepth(room) + 1];
      return phase.kind === "route" && next?.includes(action.room) ? enterRoom(run, action.room) : run;
    }
    case "extract":
      return phase.kind === "route" && room === "camp" ? { ...run, phase: { kind: "finish", end: "cashed-out" } } : run;
  }
}
