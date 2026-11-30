import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { updateDiaryItemQuantity, calculateItemMacros, summarizeDiaryItems, MacroItem } from '../services/diaryService';
import { AppError } from '../utils/AppError';

vi.mock('../lib/prisma', () => ({
    default: {
        diaryEntryItem: {
            update: vi.fn(),
        },
    },
}));

const itemId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';
const userId = 'b1c2d3e4-0000-4000-8000-000000000001';

const notFoundError = () =>
    new Prisma.PrismaClientKnownRequestError('No record found', { code: 'P2025', clientVersion: 'test' });

describe('updateDiaryItemQuantity', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should scope the update to items owned by the user', async () => {
        vi.mocked(prisma.diaryEntryItem.update).mockResolvedValue({} as never);

        await updateDiaryItemQuantity(itemId, userId, 10);

        expect(prisma.diaryEntryItem.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: itemId, diaryEntry: { userId } },
            }),
        );
    });

    it('should pass quantity as string to avoid Decimal float drift', async () => {
        vi.mocked(prisma.diaryEntryItem.update).mockResolvedValue({} as never);

        await updateDiaryItemQuantity(itemId, userId, 9.7);

        expect(prisma.diaryEntryItem.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: { quantity: '9.7' },
            }),
        );
    });

    it('should throw 404 AppError when no record matches (P2025)', async () => {
        vi.mocked(prisma.diaryEntryItem.update).mockRejectedValue(notFoundError());

        const promise = updateDiaryItemQuantity(itemId, userId, 10);

        await expect(promise).rejects.toBeInstanceOf(AppError);
        await expect(promise).rejects.toMatchObject({ statusCode: 404 });
    });

    it('should rethrow unexpected errors unchanged', async () => {
        const dbError = new Error('Connection refused');
        vi.mocked(prisma.diaryEntryItem.update).mockRejectedValue(dbError);

        await expect(updateDiaryItemQuantity(itemId, userId, 10)).rejects.toBe(dbError);
    });
});

const decimal = (value: string) => new Prisma.Decimal(value);

const macroSource = (calories: string, protein: string, carbs: string, fat: string) => ({
    calories: decimal(calories),
    protein: decimal(protein),
    carbs: decimal(carbs),
    fat: decimal(fat),
});

const productItem = (grams: string, isEaten: boolean, product = macroSource('100', '10', '20', '5')): MacroItem => ({
    quantity: decimal(grams),
    isEaten,
    product,
    recipe: null,
    userRecipe: null,
});

describe('calculateItemMacros', () => {
    it('should scale product macros from per-100g values', () => {
        const macros = calculateItemMacros(productItem('250', true));

        expect(macros.calories.toString()).toBe('250');
        expect(macros.protein.toString()).toBe('25');
        expect(macros.carbs.toString()).toBe('50');
        expect(macros.fat.toString()).toBe('12.5');
    });

    it('should not drift on decimal values (9.7 stays 9.7)', () => {
        const macros = calculateItemMacros(productItem('100', true, macroSource('9.7', '0', '0', '0')));

        expect(macros.calories.toString()).toBe('9.7');
    });

    it('should scale a recipe to the logged portion', () => {
        // Whole recipe: 500 g, 1000 kcal. Logged portion: 200 g -> 2/5 of the recipe.
        const item: MacroItem = {
            quantity: decimal('200'),
            isEaten: true,
            product: null,
            recipe: {
                products: [
                    { quantity: decimal('300'), product: macroSource('200', '10', '30', '5') },
                    { quantity: decimal('200'), product: macroSource('200', '0', '10', '10') },
                ],
            },
            userRecipe: null,
        };

        expect(calculateItemMacros(item).calories.toString()).toBe('400');
    });

    it('should scale a user recipe the same way', () => {
        const item: MacroItem = {
            quantity: decimal('50'),
            isEaten: true,
            product: null,
            recipe: null,
            userRecipe: {
                userRecipeIngredients: [{ quantity: decimal('100'), product: macroSource('300', '0', '0', '0') }],
            },
        };

        expect(calculateItemMacros(item).calories.toString()).toBe('150');
    });

    it('should return zero for a recipe without ingredients (no division by zero)', () => {
        const item: MacroItem = {
            quantity: decimal('200'),
            isEaten: true,
            product: null,
            recipe: { products: [] },
            userRecipe: null,
        };

        expect(calculateItemMacros(item).calories.toString()).toBe('0');
    });
});

describe('summarizeDiaryItems', () => {
    it('should split totals into eaten and planned items', () => {
        const summary = summarizeDiaryItems([
            productItem('100', true),
            productItem('200', true),
            productItem('50', false),
        ]);

        expect(summary.eaten).toEqual({ calories: 300, protein: 30, carbs: 60, fat: 15 });
        expect(summary.planned).toEqual({ calories: 50, protein: 5, carbs: 10, fat: 2.5 });
    });

    it('should return zeros for an empty day', () => {
        const summary = summarizeDiaryItems([]);

        expect(summary.eaten).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0 });
        expect(summary.planned).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0 });
    });

    it('should round totals to one decimal place', () => {
        const summary = summarizeDiaryItems([productItem('33', true, macroSource('10.55', '0', '0', '0'))]);

        expect(summary.eaten.calories).toBe(3.5);
    });
});
