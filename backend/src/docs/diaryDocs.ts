import { registry, errorSchema } from '../swagger';
import { copyMealSchema, diaryBatchSchema, diaryEntrySchema, updateQuantitySchema } from '../schemas/diarySchema';
import { RecipeCategory } from '../generated/prisma';
import { productResponseSchema, decimalString } from './sharedSchemas';
import { z } from 'zod';

const errorContent = { 'application/json': { schema: errorSchema } };

// The bare row: what the PATCH/DELETE item endpoints return (no relations included)
const diaryItemBaseSchema = z.object({
    id: z.string(),
    diaryEntryId: z.string(),
    productId: z.string().nullable(),
    recipeId: z.string().nullable(),
    userRecipeId: z.string().nullable(),
    mealType: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']),
    isEaten: z.boolean(),
    quantity: decimalString,
    createdAt: z.string(),
});

// GET /diary includes the product or recipe with all its ingredients
const diaryItemSchema = diaryItemBaseSchema.extend({
    product: productResponseSchema.nullable(),
    recipe: z
        .object({
            id: z.string(),
            name: z.string(),
            createdAt: z.string(),
            products: z.array(
                z.object({
                    id: z.string(),
                    recipeId: z.string(),
                    productId: z.string(),
                    quantity: decimalString,
                    createdAt: z.string(),
                    product: productResponseSchema,
                }),
            ),
            steps: z.array(z.string()),
            categories: z.array(z.enum(RecipeCategory)),
        })
        .nullable(),
    userRecipe: z
        .object({
            id: z.string(),
            userId: z.string(),
            createdAt: z.string(),
            sourceRecipeId: z.string().nullable(),
            name: z.string(),
            userRecipeIngredients: z.array(
                z.object({
                    id: z.string(),
                    userRecipeId: z.string(),
                    productId: z.string(),
                    quantity: z.string(),
                    createdAt: z.string(),
                    updatedAt: z.string(),
                    product: productResponseSchema,
                }),
            ),
            steps: z.array(z.string()),
        })
        .nullable(),
});

// The bare day row: what POST /diary and DELETE /diary/{id} return (no items included)
const diaryEntryBaseSchema = z.object({
    id: z.string(),
    date: z.string(),
    userId: z.string(),
    createdAt: z.string(),
});

const diaryEntryResponseSchema = diaryEntryBaseSchema.extend({
    items: z.array(diaryItemSchema),
});

registry.registerPath({
    method: 'post',
    path: '/diary',
    tags: ['Diary'],
    summary: 'Add diary entry',
    security: [{ cookieAuth: [] }],
    request: {
        body: { content: { 'application/json': { schema: diaryEntrySchema } } },
    },
    responses: {
        201: {
            description: 'Entry added',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), newDiaryEntry: diaryEntryBaseSchema }),
                },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'get',
    path: '/diary',
    tags: ['Diary'],
    summary: 'Get user diary',
    security: [{ cookieAuth: [] }],
    request: {
        query: z.object({ date: z.string().optional() }),
    },
    responses: {
        200: {
            description: 'Diary entries',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), diaryEntries: z.array(diaryEntryResponseSchema) }),
                },
            },
        },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

const macroTotalsSchema = z.object({
    calories: z.number(),
    protein: z.number(),
    carbs: z.number(),
    fat: z.number(),
});

registry.registerPath({
    method: 'get',
    path: '/diary/summary',
    tags: ['Diary'],
    summary:
        'Get per-day macro totals for a date range (max 92 days): eaten vs. planned items; itemsCount 0 means nothing was logged',
    security: [{ cookieAuth: [] }],
    request: {
        query: z.object({ from: z.string(), to: z.string() }),
    },
    responses: {
        200: {
            description: 'One summary per day of the range, empty days included',
            content: {
                'application/json': {
                    schema: z.object({
                        message: z.string(),
                        days: z.array(
                            z.object({
                                date: z.string(),
                                itemsCount: z.number(),
                                eaten: macroTotalsSchema,
                                planned: macroTotalsSchema,
                            }),
                        ),
                    }),
                },
            },
        },
        400: { description: 'Invalid date or range', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'delete',
    path: '/diary/{id}',
    tags: ['Diary'],
    summary: 'Delete diary entry',
    security: [{ cookieAuth: [] }],
    request: {
        params: z.object({ id: z.uuid() }),
    },
    responses: {
        200: {
            description: 'Entry deleted',
            content: {
                'application/json': { schema: z.object({ message: z.string(), deleted: diaryEntryBaseSchema }) },
            },
        },
        404: { description: 'Entry not found', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'patch',
    path: '/diary/{id}/eaten',
    tags: ['Diary'],
    summary: 'Toggle eaten status of diary item',
    security: [{ cookieAuth: [] }],
    request: {
        params: z.object({ id: z.uuid() }),
        body: { content: { 'application/json': { schema: z.object({ isEaten: z.boolean() }) } } },
    },
    responses: {
        200: {
            description: 'Item updated',
            content: {
                'application/json': { schema: z.object({ message: z.string(), updated: diaryItemBaseSchema }) },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Item not found', content: errorContent },
    },
});

registry.registerPath({
    method: 'patch',
    path: '/diary/{id}/quantity',
    tags: ['Diary'],
    summary: 'Update quantity of diary item',
    security: [{ cookieAuth: [] }],
    request: {
        params: z.object({ id: z.uuid() }),
        body: { content: { 'application/json': { schema: updateQuantitySchema } } },
    },
    responses: {
        200: {
            description: 'Item updated',
            content: {
                'application/json': { schema: z.object({ message: z.string(), updated: diaryItemBaseSchema }) },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Item not found', content: errorContent },
    },
});

registry.registerPath({
    method: 'delete',
    path: '/diary/{id}/item',
    tags: ['Diary'],
    summary: 'Delete diary item',
    security: [{ cookieAuth: [] }],
    request: {
        params: z.object({ id: z.uuid() }),
    },
    responses: {
        200: {
            description: 'Item deleted',
            content: {
                'application/json': { schema: z.object({ message: z.string(), deleted: diaryItemBaseSchema }) },
            },
        },
        404: { description: 'Item not found', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'post',
    path: '/diary/copy-meal',
    tags: ['Diary'],
    summary: 'Copy every item of one meal to another day and/or meal type',
    security: [{ cookieAuth: [] }],
    request: {
        body: { content: { 'application/json': { schema: copyMealSchema } } },
    },
    responses: {
        201: {
            description: 'Meal copied',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), copiedCount: z.number() }),
                },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Source meal is empty', content: errorContent },
    },
});

registry.registerPath({
    method: 'delete',
    path: '/diary/meal',
    tags: ['Diary'],
    summary: 'Delete every item (products and recipes) of one meal on one day',
    description: 'Idempotent: an already empty meal returns 200 with deleted = 0.',
    security: [{ cookieAuth: [] }],
    request: {
        query: z.object({
            date: z.string(),
            mealType: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']),
        }),
    },
    responses: {
        200: {
            description: 'Meal cleared',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), deleted: z.number() }),
                },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

const batchBody = { content: { 'application/json': { schema: diaryBatchSchema } } };

registry.registerPath({
    method: 'post',
    path: '/diary/batch/preview',
    tags: ['Diary'],
    summary: 'Preview what a batch of diary items would add (names, macros, day totals). Writes nothing.',
    security: [{ cookieAuth: [] }],
    request: { body: batchBody },
    responses: {
        200: {
            description: 'Preview of the batch',
            content: {
                'application/json': {
                    schema: z.object({
                        message: z.string(),
                        items: z.array(
                            z.object({
                                date: z.string(),
                                mealType: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']),
                                productId: z.string().optional(),
                                recipeId: z.string().optional(),
                                userRecipeId: z.string().optional(),
                                quantity: z.number(),
                                isEaten: z.boolean(),
                                name: z.string(),
                                macros: macroTotalsSchema,
                            }),
                        ),
                        days: z.array(z.object({ date: z.string(), totals: macroTotalsSchema })),
                    }),
                },
            },
        },
        400: { description: 'Invalid batch or unknown product/recipe', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'post',
    path: '/diary/batch',
    tags: ['Diary'],
    summary: 'Add many diary items in one transaction (all-or-nothing). Never edits or deletes existing items.',
    security: [{ cookieAuth: [] }],
    request: { body: batchBody },
    responses: {
        201: {
            description: 'Items added',
            content: { 'application/json': { schema: z.object({ message: z.string(), created: z.number() }) } },
        },
        400: { description: 'Invalid batch or unknown product/recipe', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
        403: { description: 'Api token without write permission', content: errorContent },
    },
});
