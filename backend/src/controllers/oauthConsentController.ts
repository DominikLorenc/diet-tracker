import { Request, Response, NextFunction } from 'express';
import { approveOAuthRequestSchema, oauthRequestIdSchema } from '../schemas/oauthConsentSchema';
import { sendValidationError } from '../utils/sendValidationError';
import { getPendingAuthorization, takePendingAuthorization } from '../oauth/authorizationStore';
import { approvePendingAuthorization, denyPendingAuthorization } from '../oauth/oauthProvider';

// Same 404 for "never existed", "expired" and "already answered" — nothing to probe.
const sendRequestNotFound = (res: Response) =>
    res.status(404).json({ message: 'This connection request has expired. Start connecting again in Claude.' });

// What the consent page shows: who asks, and where the user will be sent back to.
export const getOAuthRequest = (req: Request, res: Response) => {
    const requestId = oauthRequestIdSchema.safeParse(req.params.id);
    if (!requestId.success) return sendValidationError(res, requestId.error);

    const pending = getPendingAuthorization(requestId.data);
    if (!pending) return sendRequestNotFound(res);

    res.status(200).json({ clientName: pending.clientName, redirectHost: new URL(pending.redirectUri).host });
};

export const approveOAuthRequest = (req: Request, res: Response, next: NextFunction) => {
    try {
        // userId comes only from the cookie session — never from the request.
        const userId = req.userId;
        if (!userId) return res.status(401).json({ message: 'Unauthorized' });

        const requestId = oauthRequestIdSchema.safeParse(req.params.id);
        if (!requestId.success) return sendValidationError(res, requestId.error);
        const body = approveOAuthRequestSchema.safeParse(req.body ?? {});
        if (!body.success) return sendValidationError(res, body.error);

        const pending = takePendingAuthorization(requestId.data);
        if (!pending) return sendRequestNotFound(res);

        const redirectTo = approvePendingAuthorization(pending, userId, body.data.canWriteDiary);
        res.status(200).json({ redirectTo });
    } catch (error) {
        next(error);
    }
};

export const denyOAuthRequest = (req: Request, res: Response) => {
    const requestId = oauthRequestIdSchema.safeParse(req.params.id);
    if (!requestId.success) return sendValidationError(res, requestId.error);

    const pending = takePendingAuthorization(requestId.data);
    if (!pending) return sendRequestNotFound(res);

    res.status(200).json({ redirectTo: denyPendingAuthorization(pending) });
};
