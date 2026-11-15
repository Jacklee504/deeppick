/**
 * Streak arithmetic over released daily dates.
 * Current streak counts consecutive released daily dates completed.
 * Computed from unique completed dates so a late completion is credited to the
 * correct day and cannot earn two days.
 */
import { addDays, utcDate } from "./clock";

export type CompletedDate = string; // YYYY-MM-DD

export function currentDateStreak(
  completed: Set<CompletedDate>,
  today: string,
  latestReleased: string,
): number {
  let streak = 0;
  let d = completed.has(today) ? today : latestReleased < today ? latestReleased : "";
  if (!d) return 0;
  while (completed.has(d)) {
    streak += 1;
    d = addDays(d, -1);
  }
  return streak;
}

export function bestDateStreak(completed: Set<CompletedDate>): number {
  const sorted = [...completed].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function todayUtc(): string {
  return utcDate(new Date());
}
