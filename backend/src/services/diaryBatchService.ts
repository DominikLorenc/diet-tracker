import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { DiaryBatchItem } from '../schemas/diarySchema';
import { MacroItem, MacroTotals, addMacros, calculateItemMacros, toMacroTotals, zeroMacros } from './diaryService';

const recipeInclude = { products: { include: { product: true } } } satisfies Prisma.RecipeInclude;
const userRecipeInclude = {
    userRecipeIngredients: { include: { product: true } },
} satisfies Prisma.UserRecipeInclude;

type ResolvedFoods = {
    products: Map<string, Prisma.ProductGetPayload<object>>;
    recipes: Map<string, Prisma.RecipeGetPayload<{ include: typeof recipeInclude }>>;
    userRecipes: Map<string, Prisma.UserRecipeGetPayload<{ include: typeof userRecipeInclude }>>;
};

export type PreviewItem = DiaryBatchItem & { name: string; macros: MacroTotals };

export type DiaryBatchPreview = {
    items: PreviewItem[];
    days: { date: string; totals: MacroTotals }[];
};

const uniqueIds = (ids: (string | undefined)[]) => [...new Set(ids.filter((id): id is string => Boolean(id)))];

// Loads every referenced food in three queries. User recipes are scoped to the owner,
// so someone else's private recipe is treated exactly like one that does not exist.
const resolveFoods = async (items: DiaryBatchItem[], userId: string): Promise<ResolvedFoods> => {
    const [products, recipes, userRecipes] = await Promise.all([
        prisma.product.findMany({ where: { id: { in: uniqueIds(items.map((item) => item.productId)) } } }),
        prisma.recipe.findMany({
            where: { id: { in: uniqueIds(items.map((item) => item.recipeId)) } },
            include: recipeInclude,
        }),
        prisma.userRecipe.findMany({
            where: { id: { in: uniqueIds(items.map((item) => item.userRecipeId)) }, userId },
            include: userRecipeInclude,
        }),
    ]);

    return {
        products: new Map(products.map((product) => [product.id, product])),
        recipes: new Map(recipes.map((recipe) => [recipe.id, recipe])),
        userRecipes: new Map(userRecipes.map((userRecipe) => [userRecipe.id, userRecipe])),
    };
};

// Same message for "missing" and "someone else's" — nothing leaks about other users' recipes.
const unknownFood = (id: string) => new AppError(`Unknown product or recipe: ${id}`, 400);

const toMacroItem = (item: DiaryBatchItem, foods: ResolvedFoods): MacroItem & { name: string } => {
    // String keeps the exact decimal value (no float drift, e.g. 9.7 -> 9.69999...).
    const quantity = new Prisma.Decimal(String(item.quantity));
    const base = { quantity, isEaten: item.isEaten, product: null, recipe: null, userRecipe: null };

    if (item.productId) {
        const product = foods.products.get(item.productId);
        if (!product) throw unknownFood(item.productId);
        return { ...base, name: product.name, product };
    }
    if (item.recipeId) {
        const recipe = foods.recipes.get(item.recipeId);
        if (!recipe) throw unknownFood(item.recipeId);
        return { ...base, name: recipe.name, recipe };
    }
    const userRecipe = item.userRecipeId ? foods.userRecipes.get(item.userRecipeId) : undefined;
    if (!userRecipe) throw unknownFood(item.userRecipeId ?? 'missing id');
    return { ...base, name: userRecipe.name, userRecipe };
};

// Computes what a batch would add — names, macros per item and per day — without writing anything.
export const previewDiaryBatch = async (items: DiaryBatchItem[], userId: string): Promise<DiaryBatchPreview> => {
    const foods = await resolveFoods(items, userId);

    const previewItems = items.map((item) => {
        const { name, ...macroItem } = toMacroItem(item, foods);
        return { item, name, macros: calculateItemMacros(macroItem) };
    });

    const totalsByDay = new Map<string, ReturnType<typeof zeroMacros>>();
    for (const { item, macros } of previewItems) {
        totalsByDay.set(item.date, addMacros(totalsByDay.get(item.date) ?? zeroMacros(), macros));
    }

    return {
        items: previewItems.map(({ item, name, macros }) => ({ ...item, name, macros: toMacroTotals(macros) })),
        days: [...totalsByDay].map(([date, totals]) => ({ date, totals: toMacroTotals(totals) })),
    };
};

const toDiaryDate = (date: string) => new Date(`${date}T00:00:00.000Z`);

// Matches the whole UTC day, like the rest of the diary code, so an existing day is always reused.
const wholeDay = (date: string) => ({ gte: toDiaryDate(date), lte: new Date(`${date}T23:59:59.999Z`) });

const groupByDate = (items: DiaryBatchItem[]) => {
    const groups = new Map<string, DiaryBatchItem[]>();
    for (const item of items) {
        groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
    }
    return groups;
};

// Adds every item, all-or-nothing: either the whole batch is written or none of it.
// Only ever creates diary items — never edits or deletes existing ones.
export const saveDiaryBatch = async (items: DiaryBatchItem[], userId: string): Promise<number> => {
    const foods = await resolveFoods(items, userId);
    items.forEach((item) => toMacroItem(item, foods)); // throws 400 before any write if a food is unknown

    return prisma.$transaction(async (tx) => {
        let created = 0;

        for (const [date, dayItems] of groupByDate(items)) {
            const diaryDate = toDiaryDate(date);
            const entry =
                (await tx.diaryEntry.findFirst({ where: { userId, date: wholeDay(date) } })) ??
                (await tx.diaryEntry.create({ data: { userId, date: diaryDate } }));

            const { count } = await tx.diaryEntryItem.createMany({
                data: dayItems.map((item) => ({
                    diaryEntryId: entry.id,
                    productId: item.productId ?? null,
                    recipeId: item.recipeId ?? null,
                    userRecipeId: item.userRecipeId ?? null,
                    quantity: String(item.quantity),
                    mealType: item.mealType,
                    isEaten: item.isEaten,
                })),
            });
            created += count;
        }

        return created;
    });
};
