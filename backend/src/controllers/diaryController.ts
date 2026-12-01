import { Request, Response, NextFunction } from 'express';
import {
    addDiaryService,
    copyMealService,
    deleteDiaryItemProductService,
    deleteDiaryService,
    getDiaryServiceByDate,
    getDiarySummaryByDate,
    updateDiaryEntry,
    updateDiaryItemQuantity,
} from '../services/diaryService';
import {
    copyMealSchema,
    diaryEntrySchema,
    dateDiarySchema,
    diaryIdSchema,
    toggleEatenSchema,
    updateQuantitySchema,
} from '../schemas/diarySchema';
import { sendValidationError } from '../utils/sendValidationError';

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

        const searchDate = dateDiarySchema.safeParse({ date: req.query.date });
        if (!searchDate.success) {
            sendValidationError(res, searchDate.error);
            return;
        }

        const summary = await getDiarySummaryByDate(searchDate.data.date, userId);

        res.status(200).json({
            message: 'Diary summary',
            date: searchDate.data.date.toISOString().slice(0, 10),
            ...summary,
        });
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
