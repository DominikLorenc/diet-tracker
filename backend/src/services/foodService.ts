import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { MacroTotals, calculateItemMacros, toMacroTotals } from './diaryService';

// What an agent needs to pick foods and amounts: one shape for products, recipes and user recipes,
// with macros per 100 g computed by the same code as the diary (one source of truth).
export type FoodKind = 'product' | 'recipe' | 'userRecipe';

export type Food = {
    kind: FoodKind;
    id: string;
    name: string;
    per100g: MacroTotals;
    gramsPerUnit: number | null; // only products: weight of one piece, e.g. one egg
    isFavorite: boolean;
};

export type FoodSearchResult = { foods: Food[] };

const RESULTS_PER_KIND = 10;
const HUNDRED_GRAMS = new Prisma.Decimal(100);

const recipeInclude = { products: { include: { product: true } } } satisfies Prisma.RecipeInclude;
const userRecipeInclude = {
    userRecipeIngredients: { include: { product: true } },
} satisfies Prisma.UserRecipeInclude;

type ProductRow = Prisma.ProductGetPayload<object>;
type RecipeRow = Prisma.RecipeGetPayload<{ include: typeof recipeInclude }>;
type UserRecipeRow = Prisma.UserRecipeGetPayload<{ include: typeof userRecipeInclude }>;

const per100g = (item: Parameters<typeof calculateItemMacros>[0]): MacroTotals =>
    toMacroTotals(calculateItemMacros(item));

const emptyItem = { quantity: HUNDRED_GRAMS, isEaten: false, product: null, recipe: null, userRecipe: null };

const toProductFood = (product: ProductRow, favoriteIds: Set<string>): Food => ({
    kind: 'product',
    id: product.id,
    name: product.name,
    per100g: per100g({ ...emptyItem, product }),
    gramsPerUnit: product.gramsPerUnit ? product.gramsPerUnit.toNumber() : null,
    isFavorite: favoriteIds.has(product.id),
});

const toRecipeFood = (recipe: RecipeRow, favoriteIds: Set<string>): Food => ({
    kind: 'recipe',
    id: recipe.id,
    name: recipe.name,
    per100g: per100g({ ...emptyItem, recipe }),
    gramsPerUnit: null,
    isFavorite: favoriteIds.has(recipe.id),
});

const toUserRecipeFood = (userRecipe: UserRecipeRow): Food => ({
    kind: 'userRecipe',
    id: userRecipe.id,
    name: userRecipe.name,
    per100g: per100g({ ...emptyItem, userRecipe }),
    gramsPerUnit: null,
    isFavorite: true, // the user's own recipes count as preferred
});

const loadFavoriteIds = async (userId: string) => {
    const [productFavorites, recipeFavorites] = await Promise.all([
        prisma.productFavorite.findMany({ where: { userId }, select: { productId: true } }),
        prisma.recipeFavorite.findMany({ where: { userId }, select: { recipeId: true } }),
    ]);
    return {
        products: new Set(productFavorites.map((favorite) => favorite.productId)),
        recipes: new Set(recipeFavorites.map((favorite) => favorite.recipeId)),
    };
};

// Catalog products and recipes are shared; user recipes are always scoped to their owner.
export const searchFoods = async (query: string, userId: string): Promise<FoodSearchResult> => {
    const nameContains = { contains: query, mode: 'insensitive' } as const;

    const [products, recipes, userRecipes, favorites] = await Promise.all([
        prisma.product.findMany({ where: { name: nameContains }, orderBy: { name: 'asc' }, take: RESULTS_PER_KIND }),
        prisma.recipe.findMany({
            where: { name: nameContains },
            include: recipeInclude,
            orderBy: { name: 'asc' },
            take: RESULTS_PER_KIND,
        }),
        prisma.userRecipe.findMany({
            where: { userId, name: nameContains },
            include: userRecipeInclude,
            orderBy: { name: 'asc' },
            take: RESULTS_PER_KIND,
        }),
        loadFavoriteIds(userId),
    ]);

    return {
        foods: [
            ...userRecipes.map(toUserRecipeFood),
            ...recipes.map((recipe) => toRecipeFood(recipe, favorites.recipes)),
            ...products.map((product) => toProductFood(product, favorites.products)),
        ],
    };
};

// The user's favorite products and recipes plus their own recipes — a good base for meal plans.
export const listFavoriteFoods = async (userId: string): Promise<FoodSearchResult> => {
    const favorites = await loadFavoriteIds(userId);

    const [products, recipes, userRecipes] = await Promise.all([
        prisma.product.findMany({ where: { id: { in: [...favorites.products] } }, orderBy: { name: 'asc' } }),
        prisma.recipe.findMany({
            where: { id: { in: [...favorites.recipes] } },
            include: recipeInclude,
            orderBy: { name: 'asc' },
        }),
        prisma.userRecipe.findMany({ where: { userId }, include: userRecipeInclude, orderBy: { name: 'asc' } }),
    ]);

    return {
        foods: [
            ...userRecipes.map(toUserRecipeFood),
            ...recipes.map((recipe) => toRecipeFood(recipe, favorites.recipes)),
            ...products.map((product) => toProductFood(product, favorites.products)),
        ],
    };
};
