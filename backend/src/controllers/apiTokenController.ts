import { Request, Response, NextFunction } from 'express';
import { createApiTokenService, listApiTokensService, revokeApiTokenService } from '../services/apiTokenService';
import { createApiTokenSchema, apiTokenIdSchema } from '../schemas/apiTokenSchema';
import { sendValidationError } from '../utils/sendValidationError';

export const createApiToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
        // userId comes only from authentication, never from the body (no mass assignment).
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }

        const validation = createApiTokenSchema.safeParse(req.body);
        if (!validation.success) {
            sendValidationError(res, validation.error);
            return;
        }

        const { token, apiToken } = await createApiTokenService(
            userId,
            validation.data.name,
            validation.data.canWriteDiary,
        );
        res.status(201).json({ message: 'Api token created', token, apiToken });
    } catch (error) {
        next(error);
    }
};

export const listApiTokens = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const apiTokens = await listApiTokensService(userId);
        res.status(200).json({ message: 'Api tokens', apiTokens });
    } catch (error) {
        next(error);
    }
};

export const revokeApiToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId;
        if (!userId) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const validation = apiTokenIdSchema.safeParse(req.params.id);
        if (!validation.success) {
            sendValidationError(res, validation.error);
            return;
        }
        const apiToken = await revokeApiTokenService(validation.data, userId);
        res.status(200).json({ message: 'Api token revoked', apiToken });
    } catch (error) {
        next(error);
    }
};
