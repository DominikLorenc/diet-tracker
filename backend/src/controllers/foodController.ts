import { Request, Response, NextFunction } from 'express';
import { listFavoriteFoods, searchFoods } from '../services/foodService';
import { foodSearchQuerySchema } from '../schemas/foodSchema';
import { sendValidationError } from '../utils/sendValidationError';

export const searchFoodsController = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const result = foodSearchQuerySchema.safeParse({ query: req.query.query });
        if (!result.success) {
            sendValidationError(res, result.error);
            return;
        }

        res.status(200).json(await searchFoods(result.data.query, userId));
    } catch (error) {
        next(error);
    }
};

export const listFavoriteFoodsController = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        res.status(200).json(await listFavoriteFoods(userId));
    } catch (error) {
        next(error);
    }
};
