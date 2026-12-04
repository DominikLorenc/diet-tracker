import { z } from 'zod';

const MAX_UTC_OFFSET_MS = 14 * 60 * 60 * 1000;
export const MIN_WEIGHT_KG = 20;
export const MAX_WEIGHT_KG = 500;

export const weightSchema = z.object({
    // Only a plain "YYYY-MM-DD" is accepted: the client sends its LOCAL calendar day.
    // A full timestamp would be converted to UTC and could land on the previous day.
    date: z.iso
        .date()
        // "YYYY-MM-DD" is parsed as UTC midnight, which is what a Postgres DATE column expects.
        .transform((value) => new Date(value))
        // The client's local day can be up to UTC+14 ahead of the server.
        .refine((date) => {
            return date.getTime() <= Date.now() + MAX_UTC_OFFSET_MS;
        }, 'Date cannot be in the future'),
    // No coerce: the body is JSON, so a weight must arrive as a real number
    // ("" or true would otherwise silently become 0 / 1).
    weight: z.number().min(MIN_WEIGHT_KG).max(MAX_WEIGHT_KG),
});

// Query params always arrive as strings: GET /weight?from=2026-11-01&to=2026-12-04
const queryDay = z.iso.date().transform((value) => new Date(value));

const DAY_MS = 24 * 60 * 60 * 1000;
// ~10 years: covers the "all" chart preset (one row per day, ~3.7k rows at most)
// while still capping how much a single request can pull.
export const MAX_RANGE_DAYS = 3660;

export const weightRangeQuerySchema = z
    .object({
        from: queryDay,
        to: queryDay,
    })
    .refine(({ from, to }) => from <= to, {
        message: '`from` cannot be later than `to`',
        path: ['from'],
    })
    .refine(({ from, to }) => to.getTime() - from.getTime() <= MAX_RANGE_DAYS * DAY_MS, {
        message: `Range cannot be longer than ${MAX_RANGE_DAYS} days`,
        path: ['to'],
    });
