import { ApiTokenScope, User } from '../generated/prisma';

declare global {
    namespace Express {
        interface Request {
            userId?: string;
            role: User['role'];
            // How the request was authenticated — api tokens get read-only, non-admin access.
            authMethod?: 'cookie' | 'apiToken';
            apiTokenScopes?: ApiTokenScope[];
        }
    }
}

export {};
