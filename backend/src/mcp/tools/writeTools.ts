import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { CallApi } from '../apiClient';
import { BatchItem, storePreview, takePreview } from '../previewStore';
import { errorResult, isoDate, macroTotalsSchema, mealTypeSchema, textResult } from './shared';

const MAX_ITEMS = 80;

const entryInputSchema = z.object({
    date: isoDate('date'),
    meal: mealTypeSchema,
    foodKind: z.enum(['product', 'recipe', 'userRecipe']),
    foodId: z.uuid(),
    grams: z.number().positive().max(5000),
    eaten: z.boolean(),
});

type EntryInput = z.infer<typeof entryInputSchema>;

const FOOD_ID_FIELD = { product: 'productId', recipe: 'recipeId', userRecipe: 'userRecipeId' } as const;

const toBatchItem = (entry: EntryInput): BatchItem => ({
    date: entry.date,
    mealType: entry.meal,
    [FOOD_ID_FIELD[entry.foodKind]]: entry.foodId,
    quantity: entry.grams,
    isEaten: entry.eaten,
});

const previewResponseSchema = z.object({
    items: z.array(
        z.object({
            date: z.string(),
            mealType: mealTypeSchema,
            quantity: z.number(),
            isEaten: z.boolean(),
            name: z.string(),
            macros: macroTotalsSchema,
        }),
    ),
    days: z.array(z.object({ date: z.string(), totals: macroTotalsSchema })),
});

const saveResponseSchema = z.object({ created: z.number() });

// ownerKey: who may save a preview (see previewStore).
export const registerWriteTools = (server: McpServer, callApi: CallApi, ownerKey: string) => {
    server.registerTool(
        'preview_diary_entries',
        {
            title: 'Preview diary entries',
            description:
                'Prepares diary items WITHOUT saving them and returns a previewId plus what would be added: ' +
                'food names, grams, meal, date, eaten/planned, macros per item and totals per day. ' +
                'Use foodKind + foodId from search_foods or get_favorite_foods; convert pieces to grams with gramsPerUnit. ' +
                'Logging what the user ate: eaten=true. A meal plan for coming days: eaten=false (planned). ' +
                'After calling this you MUST show the user the full preview (every item with grams, meal, date and kcal, ' +
                'plus day totals) and ask them to confirm. Never save without their explicit yes.',
            inputSchema: z.object({ entries: z.array(entryInputSchema).min(1).max(MAX_ITEMS) }),
            // Computes only — nothing is written.
            annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async ({ entries }) => {
            const items = entries.map(toBatchItem);
            const result = await callApi('/diary/batch/preview', previewResponseSchema, {
                method: 'POST',
                body: { items },
            });
            if (!result.ok) return errorResult(result.error);

            return textResult({
                previewId: storePreview(ownerKey, items),
                expiresInMinutes: 30,
                items: result.data.items,
                dayTotals: result.data.days,
                nextStep: 'Show this preview to the user and ask for confirmation before calling save_diary_entries.',
            });
        },
    );

    server.registerTool(
        'save_diary_entries',
        {
            title: 'Save diary entries',
            description:
                "Saves exactly the items of an earlier preview to the user's diary (all-or-nothing). " +
                'Call it ONLY after the user explicitly confirmed that exact preview in this conversation. ' +
                'If the user asked for any change, make a new preview and get a new confirmation instead. ' +
                'A previewId works once and expires after 30 minutes. This only adds items — it never edits or deletes.',
            inputSchema: z.object({ previewId: z.uuid() }),
            // Changes data (adds diary items), but never destroys anything.
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        },
        async ({ previewId }) => {
            const items = takePreview(ownerKey, previewId);
            if (!items) {
                return errorResult(
                    'This preview is unknown, already saved or expired. Create a new preview and ask the user to confirm it again.',
                );
            }

            const result = await callApi('/diary/batch', saveResponseSchema, { method: 'POST', body: { items } });
            return result.ok ? textResult({ saved: result.data.created }) : errorResult(result.error);
        },
    );
};
