import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { CallApi } from '../apiClient';
import { READ_ONLY, isoDate, toToolResult } from './shared';

// Matches the REST limit on GET /weight (schemas/weight.ts)
const MAX_WEIGHT_RANGE_DAYS = 3660;

// Decimal columns arrive as strings ("82.4"); dates as UTC midnight ISO strings.
const decimal = z.string().transform(Number);
const day = z.string().transform((value) => value.slice(0, 10));

const weightEntriesResponseSchema = z.object({
    weightEntries: z.array(z.object({ date: day, weight: decimal })),
});

const measurementsResponseSchema = z.object({
    measurements: z.array(
        z.object({
            date: day,
            waist: decimal,
            hips: decimal,
            arm: decimal,
            thigh: decimal.nullable(),
        }),
    ),
});

export const registerBodyTools = (server: McpServer, callApi: CallApi) => {
    server.registerTool(
        'get_weight_entries',
        {
            title: 'Get weight entries',
            description:
                "Returns the user's body weight (kg) for each logged day in a date range " +
                `(inclusive, at most ${MAX_WEIGHT_RANGE_DAYS} days), oldest first. The user weighs in daily or every few days. ` +
                'Days without an entry are missing data — do not treat them as zero. ' +
                'Weight swings ±0.5–1 kg day to day (water, salt, carbs), so judge the trend by comparing averages ' +
                'of whole periods (e.g. the last 7 days vs the 7 days before), never two single weigh-ins.',
            inputSchema: z.object({ from: isoDate('from'), to: isoDate('to') }),
            annotations: READ_ONLY,
        },
        async ({ from, to }) =>
            toToolResult(
                await callApi(`/weight?${new URLSearchParams({ from, to })}`, weightEntriesResponseSchema),
                (data) => data.weightEntries,
            ),
    );

    server.registerTool(
        'get_body_measurements',
        {
            title: 'Get body measurements',
            description:
                "Returns the user's body circumferences in cm (waist, hips, arm, thigh; thigh may be null for old entries), " +
                'taken about once a week, oldest first. Optionally limited to a date range (inclusive). ' +
                'Body weight is NOT here — use get_weight_entries for that.',
            inputSchema: z.object({ from: isoDate('from').optional(), to: isoDate('to').optional() }),
            annotations: READ_ONLY,
        },
        async ({ from, to }) =>
            // Weekly data stays small, so the full history is fetched and filtered here.
            toToolResult(await callApi('/measurements', measurementsResponseSchema), (data) =>
                data.measurements
                    .filter((m) => (!from || m.date >= from) && (!to || m.date <= to))
                    .sort((a, b) => a.date.localeCompare(b.date)),
            ),
    );
};
