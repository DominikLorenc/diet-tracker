import { ApiTokenScope, Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { generateApiToken } from '../utils/generateApiToken';

const TOKEN_LIFETIME_DAYS = 90;

// Fields that are safe to send to the client — tokenHash is deliberately NOT here.
const apiTokenPublicSelect = {
    id: true,
    name: true,
    createdAt: true,
    expiresAt: true,
    lastUsedAt: true,
    revokedAt: true,
    scopes: true,
} satisfies Prisma.ApiTokenSelect;

export type ApiTokenPublic = Prisma.ApiTokenGetPayload<{ select: typeof apiTokenPublicSelect }>;

type CreatedApiToken = {
    token: string; // plain token, returned once
    apiToken: ApiTokenPublic;
};

const calculateExpiresAt = (): Date => new Date(Date.now() + TOKEN_LIFETIME_DAYS * 24 * 60 * 60 * 1000);

// Read access is always granted; write (adding diary items only) must be asked for explicitly.
const toScopes = (canWriteDiary: boolean): ApiTokenScope[] =>
    canWriteDiary ? [ApiTokenScope.DIARY_READ, ApiTokenScope.DIARY_WRITE] : [ApiTokenScope.DIARY_READ];

export const createApiTokenService = async (
    userId: string,
    name: string,
    canWriteDiary: boolean,
): Promise<CreatedApiToken> => {
    const { token, tokenHash } = generateApiToken();

    // Only the hash is stored; the plain token leaves this function once and is never persisted.
    const apiToken = await prisma.apiToken.create({
        data: { userId, name, tokenHash, expiresAt: calculateExpiresAt(), scopes: toScopes(canWriteDiary) },
        select: apiTokenPublicSelect,
    });

    return { token, apiToken };
};

export const listApiTokensService = async (userId: string): Promise<ApiTokenPublic[]> =>
    prisma.apiToken.findMany({
        where: { userId },
        select: apiTokenPublicSelect,
        orderBy: { createdAt: 'desc' },
    });

type ActiveApiToken = { id: string; userId: string; scopes: ApiTokenScope[]; expiresAt: Date };

// Missing, revoked and expired tokens all return null — callers can't (and mustn't) tell them apart.
export const findActiveApiTokenByHash = async (tokenHash: string): Promise<ActiveApiToken | null> => {
    return prisma.apiToken.findFirst({
        where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, userId: true, scopes: true, expiresAt: true },
    });
};

// OAuth revocation (RFC 7009): an unknown or already revoked token is silently ignored.
export const revokeApiTokenByHash = async (tokenHash: string): Promise<void> => {
    await prisma.apiToken.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
};

export const markApiTokenUsed = async (id: string): Promise<void> => {
    await prisma.apiToken.update({ where: { id }, data: { lastUsedAt: new Date() } });
};

export const revokeApiTokenService = async (id: string, userId: string): Promise<ApiTokenPublic> => {
    try {
        // userId: no revoking someone else's token (IDOR).
        // revokedAt: null: revoking twice must not overwrite the original revocation time.
        return await prisma.apiToken.update({
            where: { id, userId, revokedAt: null },
            data: { revokedAt: new Date() },
            select: apiTokenPublicSelect,
        });
    } catch (error) {
        // Same 404 for "missing", "someone else's" and "already revoked" — nothing leaks.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
            throw new AppError('Api token not found', 404);
        }
        throw error;
    }
};
