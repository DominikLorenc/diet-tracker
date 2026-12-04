import { parseLocalDate, toLocalDateString } from "@/utils/date";

const WINDOW_DAYS = 7;
// Fewer weigh-ins than this in a window is noise, not a trend
const MIN_ENTRIES_PER_WINDOW = 2;
// Day-to-day swings (water, salt) are ~0.5 kg; smaller average changes count as stable
const STABLE_THRESHOLD_KG = 0.2;

export type TrendDirection = "up" | "down" | "stable" | "insufficient";

export type WeightTrend = {
  recentAverage: number | null;
  previousAverage: number | null;
  // recent − previous, null when either window lacks data
  delta: number | null;
  direction: TrendDirection;
  recentCount: number;
  previousCount: number;
};

type Entry = { date: string; weight: number };

const shiftDays = (day: string, days: number): string => {
  const date = parseLocalDate(day);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
};

const average = (values: number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

const directionOf = (delta: number): TrendDirection => {
  if (Math.abs(delta) < STABLE_THRESHOLD_KG) return "stable";
  return delta > 0 ? "up" : "down";
};

/**
 * Compares the average of the last 7 days (today included) with the 7 days before.
 * `today` and entry dates are LOCAL calendar days; entry dates may carry a time part.
 */
export const computeWeightTrend = (
  entries: Entry[],
  today: string,
): WeightTrend => {
  const recentStart = shiftDays(today, -(WINDOW_DAYS - 1));
  const previousStart = shiftDays(today, -(2 * WINDOW_DAYS - 1));

  const recent: number[] = [];
  const previous: number[] = [];
  for (const entry of entries) {
    const day = entry.date.slice(0, 10);
    if (day >= recentStart && day <= today) recent.push(entry.weight);
    else if (day >= previousStart && day < recentStart)
      previous.push(entry.weight);
  }

  const recentAverage = average(recent);
  const previousAverage = average(previous);
  const hasEnoughData =
    recent.length >= MIN_ENTRIES_PER_WINDOW &&
    previous.length >= MIN_ENTRIES_PER_WINDOW;
  const delta =
    hasEnoughData && recentAverage !== null && previousAverage !== null
      ? recentAverage - previousAverage
      : null;

  return {
    recentAverage,
    previousAverage,
    delta,
    direction: delta === null ? "insufficient" : directionOf(delta),
    recentCount: recent.length,
    previousCount: previous.length,
  };
};

/** First day of the 14-day window the trend needs, as "YYYY-MM-DD". */
export const trendWindowStart = (today: string): string =>
  shiftDays(today, -(2 * WINDOW_DAYS - 1));
