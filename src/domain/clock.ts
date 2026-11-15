/**
 * Injectable clock. Application code always reads time through getClock();
 * tests set a deterministic clock with setClock(). Default is the real clock.
 */
export type Clock = () => Date;

let current: Clock = () => new Date();

export function getClock(): Clock {
  return current;
}

export function now(): Date {
  return current();
}

/** Test-only: inject a deterministic clock. */
export function setClock(clock: Clock): void {
  current = clock;
}

/** Test-only: restore the real clock. */
export function resetClock(): void {
  current = () => new Date();
}

/** UTC calendar date (YYYY-MM-DD) of an instant. */
export function utcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The instant a UTC calendar date ends (next 00:00 UTC). */
export function dateEnd(utcDateStr: string): Date {
  return new Date(new Date(`${utcDateStr}T00:00:00.000Z`).getTime() + 24 * 3600_000);
}

export function addDays(utcDateStr: string, days: number): string {
  const t = new Date(`${utcDateStr}T00:00:00.000Z`);
  return new Date(t.getTime() + days * 24 * 3600_000).toISOString().slice(0, 10);
}
