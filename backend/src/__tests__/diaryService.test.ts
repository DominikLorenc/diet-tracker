import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import {
    updateDiaryItemQuantity,
    copyMealService,
    calculateItemMacros,
    summarizeDiaryItems,
    getDiarySummaryByRange,
    MacroItem,
} from '../services/diaryService';
import { AppError } from '../utils/AppError';

vi.mock('../lib/prisma', () => ({
    default: {
        diaryEntryItem: {
            update: vi.fn(),
            findMany: vi.fn(),
            createMany: vi.fn(),
        },
        diaryEntry: {
            findMany: vi.fn(),
            findFirst: vi.fn(),
            create: vi.fn(),
        },
        $transaction: vi.fn(),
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

describe('copyMealService', () => {
    const input = {
        userId,
        sourceDate: new Date('2026-12-01'),
        sourceMealType: 'LUNCH' as const,
        targetDate: new Date('2026-12-02'),
        targetMealType: 'BREAKFAST' as const,
        isEaten: false,
    };
    const sourceItem = {
        id: itemId,
        diaryEntryId: 'source-entry',
        productId: 'product-1',
        recipeId: null,
        userRecipeId: null,
        mealType: 'LUNCH' as const,
        createdAt: new Date(),
        quantity: new Prisma.Decimal('9.7'),
        isEaten: true,
    };

    beforeEach(() => {
        vi.resetAllMocks();
        // Run the transaction callback against the same mocked client
        vi.mocked(prisma.$transaction).mockImplementation(((callback: (tx: typeof prisma) => Promise<number>) =>
            callback(prisma)) as never);
        vi.mocked(prisma.diaryEntryItem.createMany).mockResolvedValue({ count: 1 });
    });

    it('should only read items of the logged-in user', async () => {
        vi.mocked(prisma.diaryEntryItem.findMany).mockResolvedValue([sourceItem]);
        vi.mocked(prisma.diaryEntry.findFirst).mockResolvedValue({ id: 'target-entry' } as never);

        await copyMealService(input);

        expect(prisma.diaryEntryItem.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    mealType: 'LUNCH',
                    diaryEntry: expect.objectContaining({ userId }),
                }),
            }),
        );
    });

    it('should throw 404 and write nothing when the source meal is empty', async () => {
        vi.mocked(prisma.diaryEntryItem.findMany).mockResolvedValue([]);

        await expect(copyMealService(input)).rejects.toMatchObject({ statusCode: 404 });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should copy items into the existing target entry with the new meal type and eaten flag', async () => {
        vi.mocked(prisma.diaryEntryItem.findMany).mockResolvedValue([sourceItem]);
        vi.mocked(prisma.diaryEntry.findFirst).mockResolvedValue({ id: 'target-entry' } as never);

        const count = await copyMealService(input);

        expect(count).toBe(1);
        expect(prisma.diaryEntry.create).not.toHaveBeenCalled();
        expect(prisma.diaryEntryItem.createMany).toHaveBeenCalledWith({
            data: [
                {
                    diaryEntryId: 'target-entry',
                    productId: 'product-1',
                    recipeId: null,
                    userRecipeId: null,
                    quantity: new Prisma.Decimal('9.7'),
                    mealType: 'BREAKFAST',
                    isEaten: false,
                },
            ],
        });
    });

    it('should create the target day entry when it does not exist yet', async () => {
        vi.mocked(prisma.diaryEntryItem.findMany).mockResolvedValue([sourceItem]);
        vi.mocked(prisma.diaryEntry.findFirst).mockResolvedValue(null);
        vi.mocked(prisma.diaryEntry.create).mockResolvedValue({ id: 'new-entry' } as never);

        await copyMealService(input);

        expect(prisma.diaryEntry.create).toHaveBeenCalledWith({ data: { userId, date: input.targetDate } });
        expect(prisma.diaryEntryItem.createMany).toHaveBeenCalledWith({
            data: [expect.objectContaining({ diaryEntryId: 'new-entry' })],
        });
    });
});

describe('getDiarySummaryByRange', () => {
    const userId = 'b1c2d3e4-0000-4000-8000-000000000001';

    const entry = (date: string, items: MacroItem[]) => ({ date: new Date(`${date}T00:00:00.000Z`), items });

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("should query only the user's entries within the whole UTC range in one call", async () => {
        vi.mocked(prisma.diaryEntry.findMany).mockResolvedValue([]);

        await getDiarySummaryByRange('2026-11-01', '2026-11-03', userId);

        expect(prisma.diaryEntry.findMany).toHaveBeenCalledTimes(1);
        const args = vi.mocked(prisma.diaryEntry.findMany).mock.calls[0][0];
        expect(args?.where).toEqual({
            userId,
            date: { gte: new Date('2026-11-01T00:00:00.000Z'), lte: new Date('2026-11-03T23:59:59.999Z') },
        });
    });

    it('should return every day of the range, with itemsCount 0 for days without entries', async () => {
        vi.mocked(prisma.diaryEntry.findMany).mockResolvedValue([
            entry('2026-11-02', [productItem('100', true), productItem('50', false)]),
        ] as never);

        const days = await getDiarySummaryByRange('2026-11-01', '2026-11-03', userId);

        expect(days.map((day) => [day.date, day.itemsCount])).toEqual([
            ['2026-11-01', 0],
            ['2026-11-02', 2],
            ['2026-11-03', 0],
        ]);
        expect(days[1].eaten.calories).toBe(100);
        expect(days[1].planned.calories).toBe(50);
    });

    it('should merge several entries of the same day', async () => {
        vi.mocked(prisma.diaryEntry.findMany).mockResolvedValue([
            entry('2026-11-02', [productItem('100', true)]),
            entry('2026-11-02', [productItem('200', true)]),
        ] as never);

        const [day] = await getDiarySummaryByRange('2026-11-02', '2026-11-02', userId);

        expect(day.itemsCount).toBe(2);
        expect(day.eaten.calories).toBe(300);
    });
});
