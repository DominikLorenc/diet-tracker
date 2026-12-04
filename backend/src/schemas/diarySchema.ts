import { z } from 'zod';
import { registry } from '../swagger';

export const mealTypeSchema = z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']);

export const diaryEntrySchema = registry.register(
    'DiaryEntry',
    z
        .object({
            date: z.coerce.date(),
            mealType: mealTypeSchema,
            productId: z.uuid().optional(),
            recipeId: z.uuid().optional(),
            userRecipeId: z.uuid().optional(),
            quantity: z.number().min(0),
            isEaten: z.boolean().optional(),
        })
        .refine(
            (data) =>
                Number(Boolean(data.productId)) +
                    Number(Boolean(data.recipeId)) +
                    Number(Boolean(data.userRecipeId)) ===
                1,
            {
                message: 'Exactly one of productId, recipeId, userRecipeId must be provided',
            },
        ),
);

export const dateDiarySchema = z.object({
    date: z.coerce.date(),
});

export const MAX_SUMMARY_RANGE_DAYS = 92;

const DAY_MS = 24 * 60 * 60 * 1000;

const countDaysInclusive = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

// Bounded range: an unbounded one (e.g. 1900..2100) would make the server sum ~73k days (resource exhaustion).
export const diarySummaryRangeSchema = z
    .object({
        from: z.iso.date({ error: 'from must be YYYY-MM-DD' }),
        to: z.iso.date({ error: 'to must be YYYY-MM-DD' }),
    })
    .refine(({ from, to }) => from <= to, { message: 'from must not be after to', path: ['to'] })
    .refine(({ from, to }) => countDaysInclusive(from, to) <= MAX_SUMMARY_RANGE_DAYS, {
        message: `Range cannot exceed ${MAX_SUMMARY_RANGE_DAYS} days`,
        path: ['to'],
    });

// A week of ~8 items a day, with headroom. Caps how much one request can write.
export const MAX_DIARY_BATCH_ITEMS = 80;

const diaryBatchItemSchema = z
    .object({
        date: z.iso.date({ error: 'date must be YYYY-MM-DD' }),
        mealType: mealTypeSchema,
        productId: z.uuid().optional(),
        recipeId: z.uuid().optional(),
        userRecipeId: z.uuid().optional(),
        quantity: z.number().positive('quantity must be greater than 0').max(5000, 'quantity cannot exceed 5000 g'),
        isEaten: z.boolean(),
    })
    .refine(
        (item) => [item.productId, item.recipeId, item.userRecipeId].filter(Boolean).length === 1,
        'Exactly one of productId, recipeId, userRecipeId must be provided',
    );

export const diaryBatchSchema = z.object({
    items: z
        .array(diaryBatchItemSchema)
        .min(1, 'At least one item is required')
        .max(MAX_DIARY_BATCH_ITEMS, `At most ${MAX_DIARY_BATCH_ITEMS} items per request`),
});

export type DiaryBatchItem = z.infer<typeof diaryBatchItemSchema>;

export const diaryIdSchema = z.uuid();

export const toggleEatenSchema = z.object({
    isEaten: z.boolean(),
});

export const updateQuantitySchema = z.object({
    quantity: z.number().positive().max(50000),
});

// Calendar day in UTC — the same day check must ignore the time part
const toDayKey = (date: Date) => date.toISOString().slice(0, 10);

export const copyMealSchema = registry.register(
    'CopyMeal',
    z
        .object({
            sourceDate: z.coerce.date(),
            sourceMealType: mealTypeSchema,
            targetDate: z.coerce.date(),
            targetMealType: mealTypeSchema,
            isEaten: z.boolean(),
        })
        .refine(
            (data) =>
                toDayKey(data.sourceDate) !== toDayKey(data.targetDate) || data.sourceMealType !== data.targetMealType,
            {
                message: 'Cannot copy a meal onto itself',
                path: ['targetMealType'],
            },
        ),
);

export const deleteMealSchema = z.object({
    mealType: mealTypeSchema,
    date: dateDiarySchema.shape.date,
});
