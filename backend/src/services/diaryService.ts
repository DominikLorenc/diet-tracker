import { Prisma, DiaryEntry, DiaryEntryItem, MealType, Product } from '../generated/prisma';
import prisma from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { toDecimalSafe } from '../utils/toDecimalSafe';

const findDiaryItemById = async (id: string): Promise<DiaryEntryItem | null> => {
    const diaryItem = await prisma.diaryEntryItem.findUnique({
        where: {
            id,
        },
    });
    return diaryItem;
};

const findDiaryByUserIdAndDate = async (userId: string, date: Date): Promise<DiaryEntry | null> => {
    const startOfDay = new Date(date);
    startOfDay.setUTCHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const diaryEntries = await prisma.diaryEntry.findFirst({
        where: {
            userId,
            date: {
                gte: startOfDay,
                lte: endOfDay,
            },
        },
    });

    return diaryEntries;
};

const createDiaryItem = async (item: Prisma.DiaryEntryItemUncheckedCreateInput): Promise<DiaryEntryItem> => {
    const newItem = await prisma.diaryEntryItem.create({
        data: toDecimalSafe(item, ['quantity']),
    });

    return newItem;
};
type AddDiaryEntryInput = {
    userId: string;
    date: Date;
    productId?: string;
    recipeId?: string;
    userRecipeId?: string;
    quantity: number;
    mealType: MealType;
    isEaten?: boolean;
};

export const addDiaryService = async (entry: AddDiaryEntryInput): Promise<DiaryEntry> => {
    const entryExist = await findDiaryByUserIdAndDate(entry.userId ?? '', new Date(entry.date));

    if (entryExist) {
        await createDiaryItem({
            diaryEntryId: entryExist.id,
            productId: entry?.productId,
            recipeId: entry?.recipeId,
            userRecipeId: entry?.userRecipeId,
            quantity: entry.quantity,
            mealType: entry?.mealType,
            isEaten: entry?.isEaten,
        });

        return entryExist;
    }

    const newDiaryEntry = await prisma.diaryEntry.create({
        data: {
            userId: entry.userId,
            date: entry.date,
            items: {
                create: toDecimalSafe(
                    {
                        productId: entry.productId,
                        recipeId: entry.recipeId,
                        userRecipeId: entry.userRecipeId,
                        quantity: entry.quantity,
                        mealType: entry.mealType,
                        isEaten: entry?.isEaten,
                    },
                    ['quantity'],
                ),
            },
        },
    });
    return newDiaryEntry;
};

// Relations needed to compute macros for every item of a diary entry.
const diaryEntryInclude = {
    items: {
        include: {
            recipe: { include: { products: { include: { product: true } } } },
            userRecipe: { include: { userRecipeIngredients: { include: { product: true } } } },
            product: true,
        },
    },
} satisfies Prisma.DiaryEntryInclude;

type DiaryEntryWithItems = Prisma.DiaryEntryGetPayload<{ include: typeof diaryEntryInclude }>;

export type Macros = {
    calories: Prisma.Decimal;
    protein: Prisma.Decimal;
    carbs: Prisma.Decimal;
    fat: Prisma.Decimal;
};

export type MacroTotals = { calories: number; protein: number; carbs: number; fat: number };

export type DiarySummary = { eaten: MacroTotals; planned: MacroTotals };

type MacroSource = Pick<Product, 'calories' | 'protein' | 'carbs' | 'fat'>;
type Ingredient = { quantity: Prisma.Decimal; product: MacroSource };

// Only the fields needed to compute macros — a full diary item from Prisma fits this shape.
export type MacroItem = {
    quantity: Prisma.Decimal;
    isEaten: boolean;
    product: MacroSource | null;
    recipe: { products: Ingredient[] } | null;
    userRecipe: { userRecipeIngredients: Ingredient[] } | null;
};

export const zeroMacros = (): Macros => ({
    calories: new Prisma.Decimal(0),
    protein: new Prisma.Decimal(0),
    carbs: new Prisma.Decimal(0),
    fat: new Prisma.Decimal(0),
});

export const addMacros = (a: Macros, b: Macros): Macros => ({
    calories: a.calories.plus(b.calories),
    protein: a.protein.plus(b.protein),
    carbs: a.carbs.plus(b.carbs),
    fat: a.fat.plus(b.fat),
});

const scaleMacros = (macros: Macros, factor: Prisma.Decimal): Macros => ({
    calories: macros.calories.mul(factor),
    protein: macros.protein.mul(factor),
    carbs: macros.carbs.mul(factor),
    fat: macros.fat.mul(factor),
});

// Product values are stored per 100 g.
const productMacros = (product: MacroSource, grams: Prisma.Decimal): Macros =>
    scaleMacros(
        { calories: product.calories, protein: product.protein, carbs: product.carbs, fat: product.fat },
        grams.div(100),
    );

// A recipe's macros are the sum of its ingredients, scaled to the portion the user logged.
const recipeMacros = (ingredients: Ingredient[], portionGrams: Prisma.Decimal): Macros => {
    const wholeRecipe = ingredients.reduce(
        (sum, ingredient) => addMacros(sum, productMacros(ingredient.product, ingredient.quantity)),
        zeroMacros(),
    );
    const totalGrams = ingredients.reduce((sum, ingredient) => sum.plus(ingredient.quantity), new Prisma.Decimal(0));

    if (totalGrams.isZero()) return zeroMacros();
    return scaleMacros(wholeRecipe, portionGrams.div(totalGrams));
};

export const calculateItemMacros = (item: MacroItem): Macros => {
    if (item.recipe) return recipeMacros(item.recipe.products, item.quantity);
    if (item.userRecipe) return recipeMacros(item.userRecipe.userRecipeIngredients, item.quantity);
    if (item.product) return productMacros(item.product, item.quantity);
    return zeroMacros();
};

const sumItemsMacros = (items: MacroItem[]): Macros =>
    items.reduce((sum, item) => addMacros(sum, calculateItemMacros(item)), zeroMacros());

// Decimal -> number happens only here, at the edge, rounded to 1 decimal place.
export const toMacroTotals = (macros: Macros): MacroTotals => ({
    calories: macros.calories.toDecimalPlaces(1).toNumber(),
    protein: macros.protein.toDecimalPlaces(1).toNumber(),
    carbs: macros.carbs.toDecimalPlaces(1).toNumber(),
    fat: macros.fat.toDecimalPlaces(1).toNumber(),
});

export const summarizeDiaryItems = (items: MacroItem[]): DiarySummary => ({
    eaten: toMacroTotals(sumItemsMacros(items.filter((item) => item.isEaten))),
    planned: toMacroTotals(sumItemsMacros(items.filter((item) => !item.isEaten))),
});

// itemsCount lets clients tell "nothing logged" apart from "logged, but zero calories".
export type DaySummary = DiarySummary & { date: string; itemsCount: number };

const DAY_MS = 24 * 60 * 60 * 1000;

// Diary dates are stored as midnight UTC, so the UTC calendar date is the day key.
const toDateKey = (date: Date): string => date.toISOString().slice(0, 10);

const listDateKeys = (from: string, to: string): string[] => {
    const keys: string[] = [];
    for (let time = Date.parse(from); time <= Date.parse(to); time += DAY_MS) {
        keys.push(toDateKey(new Date(time)));
    }
    return keys;
};

const groupItemsByDay = (entries: DiaryEntryWithItems[]): Map<string, MacroItem[]> => {
    const itemsByDay = new Map<string, MacroItem[]>();
    for (const entry of entries) {
        const key = toDateKey(entry.date);
        itemsByDay.set(key, [...(itemsByDay.get(key) ?? []), ...entry.items]);
    }
    return itemsByDay;
};

// One query for the whole range; every day in the range is returned, empty ones included.
export const getDiarySummaryByRange = async (from: string, to: string, userId: string): Promise<DaySummary[]> => {
    const diaryEntries = await prisma.diaryEntry.findMany({
        where: {
            userId,
            date: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T23:59:59.999Z`) },
        },
        include: diaryEntryInclude,
    });

    const itemsByDay = groupItemsByDay(diaryEntries);

    return listDateKeys(from, to).map((date) => {
        const items = itemsByDay.get(date) ?? [];
        return { date, itemsCount: items.length, ...summarizeDiaryItems(items) };
    });
};

export const getDiaryServiceByDate = async (date: Date, userId: string): Promise<DiaryEntryWithItems[]> => {
    const startOfDay = new Date(date);
    startOfDay.setUTCHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const diaryEntries = await prisma.diaryEntry.findMany({
        where: {
            userId,
            date: {
                gte: startOfDay,
                lte: endOfDay,
            },
        },
        include: diaryEntryInclude,
    });
    return diaryEntries;
};

export const deleteDiaryService = async (id: string, userId: string): Promise<DiaryEntry> => {
    try {
        const deleted = await prisma.diaryEntry.delete({
            where: {
                id,
                userId,
            },
        });
        return deleted;
    } catch (_error) {
        throw new AppError('Diary entry not found', 404);
    }
};

export const updateDiaryEntry = async (id: string, userId: string, isEaten: boolean): Promise<DiaryEntryItem> => {
    try {
        const updated = await prisma.diaryEntryItem.update({
            where: {
                id,
                diaryEntry: {
                    userId,
                },
            },
            data: {
                isEaten,
            },
        });
        return updated;
    } catch (_error) {
        throw new AppError('Diary entry not found', 404);
    }
};

export const deleteDiaryItemProductService = async (id: string, userId: string): Promise<DiaryEntryItem> => {
    const diaryItem = await findDiaryItemById(id);
    if (!diaryItem) {
        throw new AppError('Diary entry not found', 404);
    }

    try {
        const deleted = await prisma.diaryEntryItem.delete({
            where: {
                id,
                diaryEntry: {
                    userId,
                },
            },
        });
        return deleted;
    } catch (_error) {
        throw new AppError('Diary entry not found', 404);
    }
};

export const updateDiaryItemQuantity = async (
    id: string,
    userId: string,
    quantity: number,
): Promise<DiaryEntryItem> => {
    try {
        const updated = await prisma.diaryEntryItem.update({
            where: {
                id,
                diaryEntry: {
                    userId,
                },
            },
            data: toDecimalSafe({ quantity }, ['quantity']),
        });
        return updated;
    } catch (error) {
        // P2025 = no record matched `where` (missing or owned by another user)
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
            throw new AppError('Diary entry not found', 404);
        }
        throw error;
    }
};

// Whole UTC day around `date` — diary dates are stored as midnight UTC
const dayRange = (date: Date) => {
    const gte = new Date(date);
    gte.setUTCHours(0, 0, 0, 0);
    const lte = new Date(date);
    lte.setUTCHours(23, 59, 59, 999);
    return { gte, lte };
};

type CopyMealInput = {
    userId: string;
    sourceDate: Date;
    sourceMealType: MealType;
    targetDate: Date;
    targetMealType: MealType;
    isEaten: boolean;
};

// Copies every item of one meal into another day/meal. All-or-nothing:
// the target entry and every copied item are written in a single transaction.
export const copyMealService = async (input: CopyMealInput): Promise<number> => {
    // Scoped by userId from the token — another user's meal is simply "empty"

    const sourceItems = await prisma.diaryEntryItem.findMany({
        where: {
            mealType: input.sourceMealType,
            diaryEntry: { userId: input.userId, date: dayRange(input.sourceDate) },
        },
        orderBy: { createdAt: 'asc' },
    });

    if (sourceItems.length === 0) {
        throw new AppError('Meal to copy is empty', 404);
    }

    return prisma.$transaction(async (tx) => {
        const targetEntry =
            (await tx.diaryEntry.findFirst({
                where: { userId: input.userId, date: dayRange(input.targetDate) },
            })) ?? (await tx.diaryEntry.create({ data: { userId: input.userId, date: input.targetDate } }));

        // quantity is already a Decimal from the DB, so it's copied without float drift
        const { count } = await tx.diaryEntryItem.createMany({
            data: sourceItems.map((item) => ({
                diaryEntryId: targetEntry.id,
                productId: item.productId,
                recipeId: item.recipeId,
                userRecipeId: item.userRecipeId,
                quantity: item.quantity,
                mealType: input.targetMealType,
                isEaten: input.isEaten,
            })),
        });

        return count;
    });
};

type DeleteMealInput = {
    userId: string;
    date: Date;
    mealType: MealType;
};

export const deleteMealService = async (input: DeleteMealInput): Promise<number> => {
    const deleted = await prisma.diaryEntryItem.deleteMany({
        where: {
            diaryEntry: {
                userId: input.userId,
                date: dayRange(input.date),
            },
            mealType: input.mealType,
        },
    });
    return deleted.count;
};
