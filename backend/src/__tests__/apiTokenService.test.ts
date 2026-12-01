import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import {
    createApiTokenService,
    listApiTokensService,
    revokeApiTokenService,
    findActiveApiTokenByHash,
} from '../services/apiTokenService';
import { hashToken } from '../utils/hashToken';
import { AppError } from '../utils/AppError';

vi.mock('../lib/prisma', () => ({
    default: {
        apiToken: {
            create: vi.fn(),
            findMany: vi.fn(),
            update: vi.fn(),
            findFirst: vi.fn(),
        },
    },
}));

const userId = 'b1c2d3e4-0000-4000-8000-000000000001';
const tokenId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';
const DAY_MS = 24 * 60 * 60 * 1000;

const notFoundError = () =>
    new Prisma.PrismaClientKnownRequestError('No record found', { code: 'P2025', clientVersion: 'test' });

describe('createApiTokenService', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should return a plain dt_ token', async () => {
        vi.mocked(prisma.apiToken.create).mockResolvedValue({} as never);

        const result = await createApiTokenService(userId, 'Claude Code', false);

        expect(result.token.startsWith('dt_')).toBe(true);
    });

    it('should store only the hash of the returned token, never the token itself', async () => {
        vi.mocked(prisma.apiToken.create).mockResolvedValue({} as never);

        const result = await createApiTokenService(userId, 'Claude Code', false);

        const { data } = vi.mocked(prisma.apiToken.create).mock.calls[0][0];
        expect(data.tokenHash).toBe(hashToken(result.token));
        expect(JSON.stringify(data)).not.toContain(result.token);
    });

    it('should bind the token to the given user and name', async () => {
        vi.mocked(prisma.apiToken.create).mockResolvedValue({} as never);

        await createApiTokenService(userId, 'Claude Code', false);

        const { data } = vi.mocked(prisma.apiToken.create).mock.calls[0][0];
        expect(data).toEqual(expect.objectContaining({ userId, name: 'Claude Code' }));
    });

    it('should expire the token in 90 days', async () => {
        vi.mocked(prisma.apiToken.create).mockResolvedValue({} as never);

        await createApiTokenService(userId, 'Claude Code', false);

        const { data } = vi.mocked(prisma.apiToken.create).mock.calls[0][0];
        const expiresInMs = new Date(data.expiresAt).getTime() - Date.now();
        expect(expiresInMs).toBeGreaterThan(90 * DAY_MS - 60_000);
        expect(expiresInMs).toBeLessThanOrEqual(90 * DAY_MS);
    });

    it('should not select tokenHash back from the database', async () => {
        vi.mocked(prisma.apiToken.create).mockResolvedValue({} as never);

        await createApiTokenService(userId, 'Claude Code', false);

        const { select } = vi.mocked(prisma.apiToken.create).mock.calls[0][0];
        expect(select).toBeDefined();
        expect(select).not.toHaveProperty('tokenHash');
    });
});

describe('listApiTokensService', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("should list only the user's own tokens, newest first, without hashes", async () => {
        vi.mocked(prisma.apiToken.findMany).mockResolvedValue([]);

        await listApiTokensService(userId);

        const args = vi.mocked(prisma.apiToken.findMany).mock.calls[0][0];
        expect(args?.where).toEqual({ userId });
        expect(args?.orderBy).toEqual({ createdAt: 'desc' });
        expect(args?.select).toBeDefined();
        expect(args?.select).not.toHaveProperty('tokenHash');
    });
});

describe('revokeApiTokenService', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should scope the revoke to the owner and to active tokens only', async () => {
        vi.mocked(prisma.apiToken.update).mockResolvedValue({} as never);

        await revokeApiTokenService(tokenId, userId);

        const args = vi.mocked(prisma.apiToken.update).mock.calls[0][0];
        expect(args.where).toEqual({ id: tokenId, userId, revokedAt: null });
        expect(args.data).toEqual({ revokedAt: expect.any(Date) });
    });

    it('should throw 404 when the token does not exist, belongs to someone else or is already revoked', async () => {
        vi.mocked(prisma.apiToken.update).mockRejectedValue(notFoundError());

        await expect(revokeApiTokenService(tokenId, userId)).rejects.toEqual(new AppError('Api token not found', 404));
    });

    it('should rethrow unexpected errors', async () => {
        vi.mocked(prisma.apiToken.update).mockRejectedValue(new Error('db down'));

        await expect(revokeApiTokenService(tokenId, userId)).rejects.toThrow('db down');
    });
});

describe('findActiveApiTokenByHash', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should look up only non-revoked, non-expired tokens by hash in a single query', async () => {
        vi.mocked(prisma.apiToken.findFirst).mockResolvedValue(null);

        await findActiveApiTokenByHash('some-hash');

        const args = vi.mocked(prisma.apiToken.findFirst).mock.calls[0][0];
        expect(args?.where).toEqual({
            tokenHash: 'some-hash',
            revokedAt: null,
            expiresAt: { gt: expect.any(Date) },
        });
    });

    it('should select only id, userId, scopes and expiresAt (never the hash)', async () => {
        vi.mocked(prisma.apiToken.findFirst).mockResolvedValue(null);

        await findActiveApiTokenByHash('some-hash');

        const args = vi.mocked(prisma.apiToken.findFirst).mock.calls[0][0];
        expect(args?.select).toEqual({ id: true, userId: true, scopes: true, expiresAt: true });
    });

    it('should return null when no active token matches', async () => {
        vi.mocked(prisma.apiToken.findFirst).mockResolvedValue(null);

        await expect(findActiveApiTokenByHash('some-hash')).resolves.toBeNull();
    });
});
