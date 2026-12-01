import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError';
import { JWTSchema } from '../schemas/userSchema';
import { ApiTokenScope, Role } from '../generated/prisma';
import { hashToken } from '../utils/hashToken';
import { findActiveApiTokenByHash, markApiTokenUsed } from '../services/apiTokenService';

const BEARER_PREFIX = 'Bearer ';

const sendUnauthorized = (res: Response) => res.status(401).json({ message: 'Unauthorized' });

// Browser session: JWT in the httpOnly "token" cookie.
const authenticateWithCookie = (req: Request, res: Response, next: NextFunction) => {
    try {
        const token = req.cookies.token;
        if (!token) {
            return sendUnauthorized(res);
        }
        const decoded = verifyToken(token);

        const JWT = JWTSchema.safeParse(decoded);

        if (!JWT.success) {
            return sendUnauthorized(res);
        }

        req.userId = JWT.data.id;
        req.role = JWT.data.role;
        req.authMethod = 'cookie';

        next();
    } catch (error) {
        if (error instanceof AppError) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        return res.status(500).json({ message: 'Error' });
    }
};

type ApiTokenRoute = { method: string; path: string; scope: ApiTokenScope };

// Default deny: besides GET, an api token may call only the routes listed here.
// Write access is limited to *adding* diary items — never editing or deleting.
const API_TOKEN_NON_GET_ROUTES: ApiTokenRoute[] = [
    { method: 'POST', path: '/api/v1/diary/batch/preview', scope: ApiTokenScope.DIARY_READ },
    { method: 'POST', path: '/api/v1/diary/batch', scope: ApiTokenScope.DIARY_WRITE },
];

const requestPath = (req: Request) => req.originalUrl.split('?')[0].replace(/\/+$/, '');

const requiredScopeFor = (req: Request): ApiTokenScope | null => {
    if (req.method === 'GET') return ApiTokenScope.DIARY_READ;
    const route = API_TOKEN_NON_GET_ROUTES.find(
        ({ method, path }) => method === req.method && path === requestPath(req),
    );
    return route?.scope ?? null;
};

// Personal access token: "Authorization: Bearer dt_..." — never admin, scoped, default deny.
const authenticateWithApiToken = async (req: Request, res: Response, next: NextFunction, rawToken: string) => {
    try {
        // Checked before the lookup, so this 403 never reveals whether a token is real.
        const requiredScope = requiredScopeFor(req);
        if (!requiredScope) {
            return res.status(403).json({ message: 'Api tokens cannot call this endpoint' });
        }

        const hash = hashToken(rawToken);
        const apiToken = await findActiveApiTokenByHash(hash);
        if (!apiToken) {
            return sendUnauthorized(res);
        }

        if (!apiToken.scopes.includes(requiredScope)) {
            return res.status(403).json({ message: 'Api token is missing the required permission' });
        }

        req.userId = apiToken.userId;
        req.role = Role.USER;
        req.authMethod = 'apiToken';
        req.apiTokenScopes = apiToken.scopes;
        await markApiTokenUsed(apiToken.id);
        next();
    } catch (error) {
        next(error);
    }
};

export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    const authorization = req.headers.authorization;

    // An Authorization header wins over the cookie, so a token request never borrows a browser session.
    if (authorization?.startsWith(BEARER_PREFIX)) {
        return authenticateWithApiToken(req, res, next, authorization.slice(BEARER_PREFIX.length));
    }

    return authenticateWithCookie(req, res, next);
};

// For endpoints a token must never reach (e.g. managing tokens themselves).
export const requireCookieAuth = (req: Request, res: Response, next: NextFunction) => {
    if (req.authMethod !== 'cookie') {
        return res.status(403).json({ message: 'Forbidden' });
    }
    next();
};

export const verifyToken = (token: string) => {
    try {
        return jwt.verify(token, process.env.JWT_SECRET!);
    } catch (_error) {
        throw new AppError('Unauthorized', 401);
    }
};
