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
