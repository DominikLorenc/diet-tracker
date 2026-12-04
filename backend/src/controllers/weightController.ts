import { Request, Response, NextFunction } from 'express';
import { upsertWeightEntry, getWeightEntries } from '../services/weightService';
import { weightSchema, weightRangeQuerySchema } from '../schemas/weight';
import { sendValidationError } from '../utils/sendValidationError';

// POST /weight — body: { date: "YYYY-MM-DD", weight: number }
export const upsertWeightEntryController = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = weightSchema.safeParse(req.body);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const weightEntry = await upsertWeightEntry(userId, result.data);

        // 200, not 201: an upsert may have updated an existing day rather than created a new one.
        res.status(200).json({ message: 'Weight saved', weightEntry });
    } catch (error) {
        next(error);
    }
};

// GET /weight?from=YYYY-MM-DD&to=YYYY-MM-DD
export const getWeightEntriesController = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = weightRangeQuerySchema.safeParse(req.query);
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        const { from, to } = result.data;
        const weightEntries = await getWeightEntries(userId, from, to);

        res.status(200).json({ message: 'Weight entries', weightEntries });
    } catch (error) {
        next(error);
    }
};
