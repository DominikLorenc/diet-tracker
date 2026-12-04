import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { CallApi } from '../apiClient';
import { READ_ONLY, isoDate, macroTotalsSchema, mealTypeSchema, toToolResult } from './shared';

const MAX_RANGE_DAYS = 92;

const namedSchema = z.object({ name: z.string() }).nullable();

const diaryDayResponseSchema = z.object({
    diaryEntries: z.array(
        z.object({
            items: z.array(
                z.object({
                    mealType: mealTypeSchema,
                    quantity: z.string(),
                    isEaten: z.boolean(),
                    product: namedSchema,
                    recipe: namedSchema,
                    userRecipe: namedSchema,
                }),
            ),
        }),
    ),
});

const foodsResponseSchema = z.object({
    foods: z.array(
        z.object({
            kind: z.enum(['product', 'recipe', 'userRecipe']),
            id: z.string(),
            name: z.string(),
            per100g: macroTotalsSchema,
            gramsPerUnit: z.number().nullable(),
            isFavorite: z.boolean(),
        }),
    ),
});

const goalsResponseSchema = z.object({
    user: z.object({
        userGoals: z
            .object({
                dailyCaloriesGoal: z.number().nullable(),
                dailyProteinGoal: z.number().nullable(),
                dailyCarbsGoal: z.number().nullable(),
                dailyFatGoal: z.number().nullable(),
            })
            .nullable(),
    }),
});

const diarySummaryResponseSchema = z.object({
    days: z.array(
        z.object({ date: z.string(), itemsCount: z.number(), eaten: macroTotalsSchema, planned: macroTotalsSchema }),
    ),
});

export const registerReadTools = (server: McpServer, callApi: CallApi) => {
    server.registerTool(
        'get_diary_summary',
        {
            title: 'Get diary summary',
            description:
                "Returns the user's nutrition totals from their food diary for each day in a date range " +
                `(inclusive, at most ${MAX_RANGE_DAYS} days; for a single day use the same date for from and to). ` +
                "Each day has 'eaten' (items marked as eaten) and 'planned' (logged but not eaten yet) totals: " +
                'calories (kcal), protein, carbs and fat (grams). ' +
                'IMPORTANT: itemsCount 0 means the user logged nothing that day (missing data), NOT that they ate zero — ' +
                'exclude such days from averages and comparisons and say the data is missing. ' +
                `For periods longer than ${MAX_RANGE_DAYS} days, split them into several calls. ` +
                'Does not include workout or training data, body weight or body measurements ' +
                '(use get_weight_entries / get_body_measurements for those).',
            inputSchema: z.object({ from: isoDate('from'), to: isoDate('to') }),
            annotations: READ_ONLY,
        },
        async ({ from, to }) =>
            toToolResult(
                await callApi(`/diary/summary?${new URLSearchParams({ from, to })}`, diarySummaryResponseSchema),
                (data) => data.days,
            ),
    );

    server.registerTool(
        'get_diary_day',
        {
            title: 'Get diary day',
            description:
                "Lists every item already in the user's diary on one day: meal, food name, grams and whether it was eaten. " +
                'Use it before planning or logging a day, so you count what is already there and never add duplicates.',
            inputSchema: z.object({ date: isoDate('date') }),
            annotations: READ_ONLY,
        },
        async ({ date }) =>
            toToolResult(await callApi(`/diary?${new URLSearchParams({ date })}`, diaryDayResponseSchema), (data) =>
                data.diaryEntries
                    .flatMap((entry) => entry.items)
                    .map((item) => ({
                        meal: item.mealType,
                        name: item.product?.name ?? item.recipe?.name ?? item.userRecipe?.name ?? 'unknown',
                        grams: Number(item.quantity),
                        eaten: item.isEaten,
                    })),
            ),
    );

    server.registerTool(
        'get_macro_goals',
        {
            title: 'Get macro goals',
            description:
                "Returns the user's daily goals: calories (kcal), protein, carbs and fat (grams). " +
                'Use them as the target when planning meals and when judging how a day went.',
            inputSchema: z.object({}),
            annotations: READ_ONLY,
        },
        async () =>
            toToolResult(await callApi('/users/me', goalsResponseSchema), (data) => ({
                // Only the goals go to the model — not the email or other profile data.
                goals: data.user.userGoals,
            })),
    );

    server.registerTool(
        'search_foods',
        {
            title: 'Search foods',
            description:
                "Searches the food catalog by name: products, shared recipes and the user's own recipes. " +
                'Each result has kind + id (needed to log it), macros per 100 g, gramsPerUnit (weight of one piece, ' +
                'e.g. one egg; null when unknown) and isFavorite. ' +
                "Search with short Polish names (e.g. 'jajko', 'owsianka'). " +
                'If nothing matches, the food is NOT in the catalog: tell the user it will not be added — never substitute another food silently.',
            inputSchema: z.object({ query: z.string().min(2).max(100) }),
            annotations: READ_ONLY,
        },
        async ({ query }) =>
            toToolResult(
                await callApi(`/foods/search?${new URLSearchParams({ query })}`, foodsResponseSchema),
                (data) => data.foods,
            ),
    );

    server.registerTool(
        'get_favorite_foods',
        {
            title: 'Get favorite foods',
            description:
                "Returns the user's favorite products and recipes plus their own recipes, with macros per 100 g. " +
                'Prefer these when building a meal plan, so the plan is made of foods the user likes.',
            inputSchema: z.object({}),
            annotations: READ_ONLY,
        },
        async () => toToolResult(await callApi('/foods/favorites', foodsResponseSchema), (data) => data.foods),
    );
};
