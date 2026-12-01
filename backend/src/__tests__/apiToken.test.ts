import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import { createApiTokenService, listApiTokensService, revokeApiTokenService } from '../services/apiTokenService';
import { AppError } from '../utils/AppError';
import { ApiTokenScope } from '../generated/prisma';

process.env.JWT_SECRET = 'test-secret';

vi.mock('../services/apiTokenService');

const tokenUserId = crypto.randomUUID();
const otherUserId = crypto.randomUUID();
const cookie = 'token=' + jwt.sign({ id: tokenUserId, role: 'USER' }, process.env.JWT_SECRET!);
const apiTokenId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';

const apiToken = {
    id: apiTokenId,
    name: 'Claude Code',
    createdAt: new Date(),
    expiresAt: new Date(),
    lastUsedAt: null,
    revokedAt: null,
    scopes: [ApiTokenScope.DIARY_READ],
};

describe('POST /api/v1/api-tokens', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should return 201 with the plain token and its public data', async () => {
        vi.mocked(createApiTokenService).mockResolvedValue({ token: 'dt_abc', apiToken });

        const res = await request(app).post('/api/v1/api-tokens').set('Cookie', [cookie]).send({ name: 'Claude Code' });

        expect(res.status).toBe(201);
        expect(res.body.token).toBe('dt_abc');
        expect(res.body.apiToken.name).toBe('Claude Code');
    });

    it('should create the token for the logged-in user, ignoring userId in the body', async () => {
        vi.mocked(createApiTokenService).mockResolvedValue({ token: 'dt_abc', apiToken });

        await request(app)
            .post('/api/v1/api-tokens')
            .set('Cookie', [cookie])
            .send({ name: 'Claude Code', userId: otherUserId });

        expect(createApiTokenService).toHaveBeenCalledWith(tokenUserId, 'Claude Code', false);
    });

    it('should trim the token name', async () => {
        vi.mocked(createApiTokenService).mockResolvedValue({ token: 'dt_abc', apiToken });

        await request(app).post('/api/v1/api-tokens').set('Cookie', [cookie]).send({ name: '  Claude Code  ' });

        expect(createApiTokenService).toHaveBeenCalledWith(tokenUserId, 'Claude Code', false);
    });

    it.each([
        ['missing', {}],
        ['empty', { name: '' }],
        ['whitespace only', { name: '   ' }],
        ['too long', { name: 'a'.repeat(101) }],
    ])('should return 400 when the name is %s', async (_label, body) => {
        const res = await request(app).post('/api/v1/api-tokens').set('Cookie', [cookie]).send(body);

        expect(res.status).toBe(400);
        expect(createApiTokenService).not.toHaveBeenCalled();
    });

    it('should return 401 when the user is not logged in', async () => {
        const res = await request(app).post('/api/v1/api-tokens').send({ name: 'Claude Code' });

        expect(res.status).toBe(401);
    });
});

describe('GET /api/v1/api-tokens', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("should return 200 with the logged-in user's tokens", async () => {
        vi.mocked(listApiTokensService).mockResolvedValue([apiToken]);

        const res = await request(app).get('/api/v1/api-tokens').set('Cookie', [cookie]);

        expect(res.status).toBe(200);
        expect(res.body.apiTokens).toHaveLength(1);
        expect(listApiTokensService).toHaveBeenCalledWith(tokenUserId);
    });

    it('should return 401 when the user is not logged in', async () => {
        const res = await request(app).get('/api/v1/api-tokens');

        expect(res.status).toBe(401);
    });
});

describe('DELETE /api/v1/api-tokens/:id', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should return 200 and revoke the token as the logged-in user', async () => {
        vi.mocked(revokeApiTokenService).mockResolvedValue({ ...apiToken, revokedAt: new Date() });

        const res = await request(app).delete(`/api/v1/api-tokens/${apiTokenId}`).set('Cookie', [cookie]);

        expect(res.status).toBe(200);
        expect(revokeApiTokenService).toHaveBeenCalledWith(apiTokenId, tokenUserId);
    });

    it('should return 404 when the token is missing or belongs to someone else', async () => {
        vi.mocked(revokeApiTokenService).mockRejectedValue(new AppError('Api token not found', 404));

        const res = await request(app).delete(`/api/v1/api-tokens/${apiTokenId}`).set('Cookie', [cookie]);

        expect(res.status).toBe(404);
    });

    it('should return 400 for an invalid id', async () => {
        const res = await request(app).delete('/api/v1/api-tokens/not-a-uuid').set('Cookie', [cookie]);

        expect(res.status).toBe(400);
        expect(revokeApiTokenService).not.toHaveBeenCalled();
    });

    it('should return 401 when the user is not logged in', async () => {
        const res = await request(app).delete(`/api/v1/api-tokens/${apiTokenId}`);

        expect(res.status).toBe(401);
    });
});
