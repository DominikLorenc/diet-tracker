import { Request, Response, NextFunction } from 'express';
import {
    addDiaryService,
    copyMealService,
    deleteDiaryItemProductService,
    deleteDiaryService,
    deleteMealService,
    getDiaryServiceByDate,
    getDiarySummaryByRange,
    updateDiaryEntry,
    updateDiaryItemQuantity,
} from '../services/diaryService';
import {
    copyMealSchema,
    diaryEntrySchema,
    dateDiarySchema,
    diarySummaryRangeSchema,
    diaryBatchSchema,
    diaryIdSchema,
    toggleEatenSchema,
    updateQuantitySchema,
    deleteMealSchema,
} from '../schemas/diarySchema';
import { sendValidationError } from '../utils/sendValidationError';
import { previewDiaryBatch, saveDiaryBatch } from '../services/diaryBatchService';

export const createDiaryEntry = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = diaryEntrySchema.safeParse(req.body);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const { date, productId, recipeId, userRecipeId, quantity, mealType, isEaten } = result.data;

        const userId = req.userId;

        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const newDiaryEntry = await addDiaryService({
            date,
            productId,
            recipeId,
            userRecipeId,
            quantity,
            mealType,
            userId,
            isEaten,
        });

        res.status(201).json({ message: 'Diary entry created', newDiaryEntry });
    } catch (error) {
        next(error);
    }
};

export const getDiary = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { date } = req.query;

        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const searchDate = dateDiarySchema.safeParse({ date });
        if (!searchDate.success) {
            sendValidationError(res, searchDate.error);
            return;
        }

        const diaryEntries = await getDiaryServiceByDate(searchDate.data.date, userId);

        res.status(200).json({ message: 'Diary entries', diaryEntries });
    } catch (error) {
        next(error);
    }
};

export const getDiarySummary = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const range = diarySummaryRangeSchema.safeParse({ from: req.query.from, to: req.query.to });
        if (!range.success) {
            sendValidationError(res, range.error);
            return;
        }

        const days = await getDiarySummaryByRange(range.data.from, range.data.to, userId);

        res.status(200).json({ message: 'Diary summary', days });
    } catch (error) {
        next(error);
    }
};

export const deleteDiaryEntry = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;

        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = diaryIdSchema.safeParse(id);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const deleted = await deleteDiaryService(result.data, userId);
        res.status(200).json({ message: 'Diary entry deleted', deleted });
    } catch (error) {
        next(error);
    }
};

export const toggleEatenItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;

        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = diaryIdSchema.safeParse(id);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const validation = toggleEatenSchema.safeParse(req.body);
        if (!validation.success) {
            sendValidationError(res, validation.error);
            return;
        }

        const { isEaten } = validation.data;

        const updated = await updateDiaryEntry(result.data, userId, isEaten);
        res.status(200).json({ message: 'Diary entry updated', updated });
    } catch (error) {
        next(error);
    }
};

export const deleteDiaryItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;

        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = diaryIdSchema.safeParse(id);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const deleted = await deleteDiaryItemProductService(result.data, userId);
        res.status(200).json({ message: 'Diary entry deleted', deleted });
    } catch (error) {
        next(error);
    }
};

export const deleteMeal = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = deleteMealSchema.safeParse(req.query);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const deleted = await deleteMealService({ ...result.data, userId });
        res.status(200).json({ message: 'Meal deleted', deleted });
    } catch (error) {
        next(error);
    }
};

export const updateQuantityItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;

        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = diaryIdSchema.safeParse(id);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const validation = updateQuantitySchema.safeParse(req.body);
        if (!validation.success) {
            sendValidationError(res, validation.error);
            return;
        }

        const { quantity } = validation.data;

        const updated = await updateDiaryItemQuantity(result.data, userId, quantity);
        res.status(200).json({ message: 'Diary entry updated', updated });
    } catch (error) {
        next(error);
    }
};

export const copyMealToDiary = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const validation = copyMealSchema.safeParse(req.body);
        if (!validation.success) {
            sendValidationError(res, validation.error);
            return;
        }

        const copiedCount = await copyMealService({ ...validation.data, userId });
        res.status(201).json({ message: 'Meal copied', copiedCount });
    } catch (error) {
        next(error);
    }
};

// Read-only: shows what a batch would add (names, macros, day totals). Nothing is written.
export const previewDiaryBatchController = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const batch = diaryBatchSchema.safeParse(req.body);
        if (!batch.success) {
            sendValidationError(res, batch.error);
            return;
        }

        const preview = await previewDiaryBatch(batch.data.items, userId);
        res.status(200).json({ message: 'Diary batch preview', ...preview });
    } catch (error) {
        next(error);
    }
};

// Adds every item in one transaction (all-or-nothing). Never edits or deletes existing items.
export const saveDiaryBatchController = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const batch = diaryBatchSchema.safeParse(req.body);
        if (!batch.success) {
            sendValidationError(res, batch.error);
            return;
        }

        const created = await saveDiaryBatch(batch.data.items, userId);
        res.status(201).json({ message: 'Diary items added', created });
    } catch (error) {
        next(error);
    }
};
