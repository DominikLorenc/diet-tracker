import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { previewDiaryBatch, saveDiaryBatch } from '../services/diaryBatchService';
import { AppError } from '../utils/AppError';
import { DiaryBatchItem } from '../schemas/diarySchema';

const tx = {
    diaryEntry: { findFirst: vi.fn(), create: vi.fn() },
    diaryEntryItem: { createMany: vi.fn() },
};

vi.mock('../lib/prisma', () => ({
    default: {
        product: { findMany: vi.fn() },
        recipe: { findMany: vi.fn() },
        userRecipe: { findMany: vi.fn() },
        $transaction: vi.fn(),
    },
}));

const userId = 'b1c2d3e4-0000-4000-8000-000000000001';
const eggId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa601';
const oatsId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa602';
const foreignUserRecipeId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa699';

const product = (id: string, name: string, calories: string, protein: string) => ({
    id,
    name,
    calories: new Prisma.Decimal(calories),
    protein: new Prisma.Decimal(protein),
    carbs: new Prisma.Decimal('0'),
    fat: new Prisma.Decimal('0'),
});

const item = (overrides: Partial<DiaryBatchItem>): DiaryBatchItem => ({
    date: '2026-12-02',
    mealType: 'BREAKFAST',
    quantity: 100,
    isEaten: false,
    ...overrides,
});

const mockFoods = () => {
    vi.mocked(prisma.product.findMany).mockResolvedValue([
        product(eggId, 'Jajko kurze', '143', '12.6'),
        product(oatsId, 'Płatki owsiane', '372', '13.2'),
    ] as never);
    vi.mocked(prisma.recipe.findMany).mockResolvedValue([]);
    vi.mocked(prisma.userRecipe.findMany).mockResolvedValue([]);
};

describe('previewDiaryBatch', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mockFoods();
    });

    it('should return names and macros for every item and totals per day', async () => {
        const preview = await previewDiaryBatch(
            [
                item({ productId: eggId, quantity: 120 }),
                item({ productId: oatsId, quantity: 50 }),
                item({ productId: eggId, quantity: 60, date: '2026-12-03' }),
            ],
            userId,
        );

        expect(preview.items.map((i) => [i.name, i.macros.calories])).toEqual([
            ['Jajko kurze', 171.6],
            ['Płatki owsiane', 186],
            ['Jajko kurze', 85.8],
        ]);
        expect(preview.days).toEqual([
            { date: '2026-12-02', totals: expect.objectContaining({ calories: 357.6 }) },
            { date: '2026-12-03', totals: expect.objectContaining({ calories: 85.8 }) },
        ]);
    });

    it('should reject an unknown product with 400', async () => {
        await expect(
            previewDiaryBatch([item({ productId: 'e87f94c7-0e0c-46ab-90a2-000000000000' })], userId),
        ).rejects.toEqual(expect.objectContaining({ statusCode: 400 }));
    });

    it("should look up user recipes only among the user's own, so a foreign one is unknown", async () => {
        await expect(previewDiaryBatch([item({ userRecipeId: foreignUserRecipeId })], userId)).rejects.toBeInstanceOf(
            AppError,
        );

        const args = vi.mocked(prisma.userRecipe.findMany).mock.calls[0][0];
        expect(args?.where).toEqual(expect.objectContaining({ userId }));
    });
});

describe('saveDiaryBatch', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mockFoods();
        vi.mocked(prisma.$transaction).mockImplementation((callback) => callback(tx as never));
        tx.diaryEntryItem.createMany.mockImplementation(({ data }) => Promise.resolve({ count: data.length }));
    });

    it('should reuse an existing day and create a missing one, inside one transaction', async () => {
        tx.diaryEntry.findFirst.mockResolvedValueOnce({ id: 'existing-day' }).mockResolvedValueOnce(null);
        tx.diaryEntry.create.mockResolvedValue({ id: 'new-day' });

        const created = await saveDiaryBatch(
            [item({ productId: eggId }), item({ productId: oatsId, date: '2026-12-03' })],
            userId,
        );

        expect(created).toBe(2);
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(tx.diaryEntry.create).toHaveBeenCalledWith({
            data: { userId, date: new Date('2026-12-03T00:00:00.000Z') },
        });
        const firstDayItems = tx.diaryEntryItem.createMany.mock.calls[0][0].data;
        expect(firstDayItems[0]).toEqual(expect.objectContaining({ diaryEntryId: 'existing-day', productId: eggId }));
    });

    it("should only look for the user's own day entries", async () => {
        tx.diaryEntry.findFirst.mockResolvedValue({ id: 'existing-day' });

        await saveDiaryBatch([item({ productId: eggId })], userId);

        expect(tx.diaryEntry.findFirst.mock.calls[0][0].where).toEqual(expect.objectContaining({ userId }));
    });

    it('should pass quantity as a string to avoid Decimal float drift', async () => {
        tx.diaryEntry.findFirst.mockResolvedValue({ id: 'existing-day' });

        await saveDiaryBatch([item({ productId: eggId, quantity: 9.7 })], userId);

        expect(tx.diaryEntryItem.createMany.mock.calls[0][0].data[0].quantity).toBe('9.7');
    });

    it('should not start a transaction at all when any food is unknown', async () => {
        await expect(
            saveDiaryBatch(
                [item({ productId: eggId }), item({ productId: 'e87f94c7-0e0c-46ab-90a2-000000000000' })],
                userId,
            ),
        ).rejects.toEqual(expect.objectContaining({ statusCode: 400 }));

        expect(prisma.$transaction).not.toHaveBeenCalled();
    });
});
