import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { listFavoriteFoods, searchFoods } from '../services/foodService';

vi.mock('../lib/prisma', () => ({
    default: {
        product: { findMany: vi.fn() },
        recipe: { findMany: vi.fn() },
        userRecipe: { findMany: vi.fn() },
        productFavorite: { findMany: vi.fn() },
        recipeFavorite: { findMany: vi.fn() },
    },
}));

const userId = 'b1c2d3e4-0000-4000-8000-000000000001';

const macros = (calories: string, protein: string) => ({
    calories: new Prisma.Decimal(calories),
    protein: new Prisma.Decimal(protein),
    carbs: new Prisma.Decimal('0'),
    fat: new Prisma.Decimal('0'),
});

const egg = { id: 'egg', name: 'Jajko kurze', gramsPerUnit: new Prisma.Decimal('60'), ...macros('143', '12.6') };
const oats = { id: 'oats', name: 'Płatki owsiane', gramsPerUnit: null, ...macros('372', '13.2') };

// Whole recipe: 300 g of oats (1116 kcal) + 200 g of a 0 kcal liquid = 500 g -> 223.2 kcal per 100 g.
const porridge = {
    id: 'porridge',
    name: 'Owsianka',
    products: [
        { quantity: new Prisma.Decimal('300'), product: oats },
        { quantity: new Prisma.Decimal('200'), product: { ...oats, ...macros('0', '0') } },
    ],
};

describe('searchFoods', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(prisma.product.findMany).mockResolvedValue([egg, oats] as never);
        vi.mocked(prisma.recipe.findMany).mockResolvedValue([porridge] as never);
        vi.mocked(prisma.userRecipe.findMany).mockResolvedValue([]);
        vi.mocked(prisma.productFavorite.findMany).mockResolvedValue([{ productId: 'egg' }] as never);
        vi.mocked(prisma.recipeFavorite.findMany).mockResolvedValue([]);
    });

    it('should return products with macros per 100 g and the weight of one piece', async () => {
        const { foods } = await searchFoods('ja', userId);

        expect(foods.find((food) => food.id === 'egg')).toEqual({
            kind: 'product',
            id: 'egg',
            name: 'Jajko kurze',
            per100g: { calories: 143, protein: 12.6, carbs: 0, fat: 0 },
            gramsPerUnit: 60,
            isFavorite: true,
        });
    });

    it('should compute recipe macros per 100 g from its ingredients', async () => {
        const { foods } = await searchFoods('ows', userId);

        const recipe = foods.find((food) => food.id === 'porridge');
        expect(recipe?.kind).toBe('recipe');
        expect(recipe?.per100g.calories).toBe(223.2);
    });

    it("should search only the user's own recipes", async () => {
        await searchFoods('ows', userId);

        const args = vi.mocked(prisma.userRecipe.findMany).mock.calls[0][0];
        expect(args?.where).toEqual(expect.objectContaining({ userId }));
    });
});

describe('listFavoriteFoods', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(prisma.productFavorite.findMany).mockResolvedValue([{ productId: 'egg' }] as never);
        vi.mocked(prisma.recipeFavorite.findMany).mockResolvedValue([]);
        vi.mocked(prisma.product.findMany).mockResolvedValue([egg] as never);
        vi.mocked(prisma.recipe.findMany).mockResolvedValue([]);
        vi.mocked(prisma.userRecipe.findMany).mockResolvedValue([]);
    });

    it('should read favorites and own recipes only for the given user', async () => {
        await listFavoriteFoods(userId);

        expect(vi.mocked(prisma.productFavorite.findMany).mock.calls[0][0]?.where).toEqual({ userId });
        expect(vi.mocked(prisma.recipeFavorite.findMany).mock.calls[0][0]?.where).toEqual({ userId });
        expect(vi.mocked(prisma.userRecipe.findMany).mock.calls[0][0]?.where).toEqual({ userId });
    });
});
