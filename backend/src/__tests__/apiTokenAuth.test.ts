import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import { findActiveApiTokenByHash, markApiTokenUsed } from '../services/apiTokenService';
import { getDiarySummaryByRange } from '../services/diaryService';
import { getProductByBarcode } from '../services/productService';
import { hashToken } from '../utils/hashToken';

process.env.JWT_SECRET = 'test-secret';

vi.mock('../services/apiTokenService');
vi.mock('../services/diaryService');
vi.mock('../services/productService');

const tokenOwnerId = crypto.randomUUID();
const cookieUserId = crypto.randomUUID();
const rawToken = 'dt_test-token-value';
const bearer = `Bearer ${rawToken}`;
const activeToken = { id: crypto.randomUUID(), userId: tokenOwnerId };
const emptyDay = {
    date: '2026-11-30',
    itemsCount: 0,
    eaten: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    planned: { calories: 0, protein: 0, carbs: 0, fat: 0 },
};

describe('Authorization: Bearer <api token>', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(getDiarySummaryByRange).mockResolvedValue([emptyDay]);
    });

    it('should let a valid token read data as its owner', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);

        const res = await request(app)
            .get('/api/v1/diary/summary?from=2026-11-30&to=2026-11-30')
            .set('Authorization', bearer);

        expect(res.status).toBe(200);
        expect(findActiveApiTokenByHash).toHaveBeenCalledWith(hashToken(rawToken));
        expect(getDiarySummaryByRange).toHaveBeenCalledWith('2026-11-30', '2026-11-30', tokenOwnerId);
    });

    it('should record when the token was last used', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);

        await request(app).get('/api/v1/diary/summary?from=2026-11-30&to=2026-11-30').set('Authorization', bearer);

        expect(markApiTokenUsed).toHaveBeenCalledWith(activeToken.id);
    });

    it('should return the same generic 401 for an unknown, revoked or expired token', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(null);

        const res = await request(app)
            .get('/api/v1/diary/summary?from=2026-11-30&to=2026-11-30')
            .set('Authorization', bearer);

        expect(res.status).toBe(401);
        expect(res.body).toEqual({ message: 'Unauthorized' });
        expect(getDiarySummaryByRange).not.toHaveBeenCalled();
    });

    it('should reject writes with 403 before even looking the token up (no oracle)', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);

        const res = await request(app).post('/api/v1/diary').set('Authorization', bearer).send({});

        expect(res.status).toBe(403);
        expect(findActiveApiTokenByHash).not.toHaveBeenCalled();
    });

    it('should not let a token list its own api tokens', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);

        const res = await request(app).get('/api/v1/api-tokens').set('Authorization', bearer);

        expect(res.status).toBe(403);
    });

    it('should not let a token create new api tokens (privilege escalation)', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);

        const res = await request(app).post('/api/v1/api-tokens').set('Authorization', bearer).send({ name: 'x' });

        expect(res.status).toBe(403);
    });

    it("should never grant admin rights, even with an admin's token", async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);
        vi.mocked(getProductByBarcode).mockResolvedValue(null as never);

        await request(app).get('/api/v1/products/barcode/12345678').set('Authorization', bearer);

        expect(getProductByBarcode).toHaveBeenCalledWith('12345678', false, undefined);
    });

    it('should use the token user, not a browser session sent along with it', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue(activeToken);
        const cookie = 'token=' + jwt.sign({ id: cookieUserId, role: 'ADMIN' }, process.env.JWT_SECRET!);

        await request(app)
            .get('/api/v1/diary/summary?from=2026-11-30&to=2026-11-30')
            .set('Authorization', bearer)
            .set('Cookie', [cookie]);

        expect(getDiarySummaryByRange).toHaveBeenCalledWith('2026-11-30', '2026-11-30', tokenOwnerId);
    });
});
