import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    addDiaryService,
    copyMealService,
    getDiaryServiceByDate,
    getDiarySummaryByRange,
    deleteDiaryService,
    updateDiaryItemQuantity,
} from '../services/diaryService';
import { Prisma } from '../generated/prisma';
import request from 'supertest';
import app from '../app';
import { AppError } from '../utils/AppError';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret';

vi.mock('../services/diaryService');

const tokenUserId = crypto.randomUUID();
const token = jwt.sign({ id: tokenUserId, role: 'USER' }, process.env.JWT_SECRET!);
const productId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';
const userId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';
const recipeId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';
const quantity = 1;
const diaryId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';

describe('POST /api/v1/diary', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });
    it('should return 201 and added diary entry', async () => {
        vi.mocked(addDiaryService).mockResolvedValue({
            id: '1',
            date: new Date(),
            userId,
            createdAt: new Date(),
        });
        const res = await request(app)
            .post('/api/v1/diary')
            .send({
                userId,
                date: new Date(),
                productId,
                quantity,
                mealType: 'BREAKFAST',
            })
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(201);
    });

    it('should return 400 when no source field is provided', async () => {
        const res = await request(app)
            .post('/api/v1/diary')
            .send({
                userId,
                date: new Date(),
                quantity,
                mealType: 'BREAKFAST',
            })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
    });

    it('should return 400 when more than one source field is provided', async () => {
        const res = await request(app)
            .post('/api/v1/diary')
            .send({
                userId,
                date: new Date(),
                productId,
                recipeId,
                quantity,
                mealType: 'BREAKFAST',
            })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
    });

    it('should return 400 when invalid data is provided', async () => {
        const res = await request(app)
            .post('/api/v1/diary')
            .send({
                someValue: 'Test meal',
            })
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(400);
    });

    it('should return 401 when user is not logged in', async () => {
        const res = await request(app).post('/api/v1/diary').send({
            userId,
            date: new Date(),
            productId,
            recipeId,
            quantity,
            mealType: 'BREAKFAST',
        });
        expect(res.status).toBe(401);
    });

    it('should accept userRecipeId in body and call service with it', async () => {
        const userRecipeId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';
        vi.mocked(addDiaryService).mockResolvedValue({
            id: '1',
            date: new Date(),
            userId,
            createdAt: new Date(),
        });
        const res = await request(app)
            .post('/api/v1/diary')
            .send({
                date: new Date().toISOString(),
                userRecipeId,
                quantity: 1,
                mealType: 'BREAKFAST',
            })
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(201);
        expect(addDiaryService).toHaveBeenCalledWith(expect.objectContaining({ userRecipeId }));
    });

    it('should accept isEaten in body and call service with it', async () => {
        vi.mocked(addDiaryService).mockResolvedValue({
            id: '1',
            date: new Date(),
            userId,
            createdAt: new Date(),
        });
        const res = await request(app)
            .post('/api/v1/diary')
            .send({
                date: new Date().toISOString(),
                productId,
                quantity,
                mealType: 'BREAKFAST',
                isEaten: true,
            })
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(201);
        expect(addDiaryService).toHaveBeenCalledWith(expect.objectContaining({ isEaten: true }));
    });
});

describe('GET /api/v1/diary', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });
    it('should return 200 and all diary entries', async () => {
        vi.mocked(getDiaryServiceByDate).mockResolvedValue([
            {
                id: '1',
                date: new Date(),
                userId,
                createdAt: new Date(),
                items: [],
            },
        ]);
        const res = await request(app)
            .get('/api/v1/diary?date=2023-03-01')
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(200);
    });

    it('should return 401 when user is not logged in', async () => {
        const res = await request(app).get('/api/v1/diary');
        expect(res.status).toBe(401);
    });
});

describe('GET /api/v1/diary/summary', () => {
    const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    const day = (date: string) => ({ date, itemsCount: 0, eaten: zero, planned: zero });

    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(getDiarySummaryByRange).mockResolvedValue([day('2026-11-30')]);
    });

    it('should return 200 with one summary per day', async () => {
        const res = await request(app)
            .get('/api/v1/diary/summary?from=2026-11-30&to=2026-11-30')
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(200);
        expect(res.body.days).toEqual([day('2026-11-30')]);
    });

    it('should use the user id from the token, not from the query', async () => {
        await request(app)
            .get(`/api/v1/diary/summary?from=2026-11-01&to=2026-11-30&userId=${userId}`)
            .set('Cookie', ['token=' + token]);

        expect(getDiarySummaryByRange).toHaveBeenCalledWith('2026-11-01', '2026-11-30', tokenUserId);
    });

    it('should accept a range of exactly 92 days', async () => {
        const res = await request(app)
            .get('/api/v1/diary/summary?from=2026-01-01&to=2026-04-02')
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(200);
    });

    it.each([
        ['an invalid date', 'from=not-a-date&to=2026-11-30'],
        ['a missing "to"', 'from=2026-11-30'],
        ['"from" after "to"', 'from=2026-11-30&to=2026-11-01'],
        ['a range longer than 92 days', 'from=2026-01-01&to=2026-04-03'],
        ['an absurd range (resource exhaustion)', 'from=1900-01-01&to=2100-12-31'],
    ])('should return 400 for %s', async (_label, query) => {
        const res = await request(app)
            .get(`/api/v1/diary/summary?${query}`)
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
        expect(getDiarySummaryByRange).not.toHaveBeenCalled();
    });

    it('should return 401 when user is not logged in', async () => {
        const res = await request(app).get('/api/v1/diary/summary?from=2026-11-30&to=2026-11-30');

        expect(res.status).toBe(401);
    });
});

describe('DELETE /api/v1/diary/:id', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });
    it('should return 200 and deleted diary entry', async () => {
        vi.mocked(deleteDiaryService).mockResolvedValue({
            id: '1',
            date: new Date(),
            userId,
            createdAt: new Date(),
        });
        const res = await request(app)
            .delete(`/api/v1/diary/${diaryId}`)
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(200);
    });

    it('should return 404 when diary not found', async () => {
        vi.mocked(deleteDiaryService).mockRejectedValue(new AppError('Diary not found', 404));

        const res = await request(app)
            .delete(`/api/v1/diary/${diaryId}`)
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(404);
    });

    it('should return 401 when user is not logged in', async () => {
        const res = await request(app).delete(`/api/v1/diary/${diaryId}`);
        expect(res.status).toBe(401);
    });

    it('should return 400 when invalid data is provided', async () => {
        const res = await request(app)
            .delete(`/api/v1/diary/123`)
            .set('Cookie', ['token=' + token]);
        expect(res.status).toBe(400);
    });
});

describe('PATCH /api/v1/diary/:id/quantity', () => {
    const diaryItem = {
        id: diaryId,
        diaryEntryId: diaryId,
        productId,
        recipeId: null,
        userRecipeId: null,
        mealType: 'BREAKFAST' as const,
        createdAt: new Date(),
        quantity: new Prisma.Decimal(10),
        isEaten: false,
    };

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should return 200 and call service with id, userId from token and quantity', async () => {
        vi.mocked(updateDiaryItemQuantity).mockResolvedValue(diaryItem);

        const res = await request(app)
            .patch(`/api/v1/diary/${diaryId}/quantity`)
            .send({ quantity: 10 })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(200);
        expect(updateDiaryItemQuantity).toHaveBeenCalledWith(diaryId, tokenUserId, 10);
    });

    it('should accept decimal quantity', async () => {
        vi.mocked(updateDiaryItemQuantity).mockResolvedValue(diaryItem);

        const res = await request(app)
            .patch(`/api/v1/diary/${diaryId}/quantity`)
            .send({ quantity: 12.5 })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(200);
        expect(updateDiaryItemQuantity).toHaveBeenCalledWith(diaryId, tokenUserId, 12.5);
    });

    it('should return 401 when user is not logged in', async () => {
        const res = await request(app).patch(`/api/v1/diary/${diaryId}/quantity`).send({ quantity: 10 });

        expect(res.status).toBe(401);
        expect(updateDiaryItemQuantity).not.toHaveBeenCalled();
    });

    it('should return 400 when id is not a uuid', async () => {
        const res = await request(app)
            .patch('/api/v1/diary/abc/quantity')
            .send({ quantity: 10 })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
        expect(updateDiaryItemQuantity).not.toHaveBeenCalled();
    });

    it.each([
        ['zero', 0],
        ['negative', -5],
        ['above max', 50001],
        ['numeric string', '10'],
        ['boolean', true],
        ['array', [25]],
        ['null', null],
    ])('should return 400 when quantity is %s', async (_label, quantity) => {
        const res = await request(app)
            .patch(`/api/v1/diary/${diaryId}/quantity`)
            .send({ quantity })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
        expect(updateDiaryItemQuantity).not.toHaveBeenCalled();
    });

    it('should return 400 when quantity is missing', async () => {
        const res = await request(app)
            .patch(`/api/v1/diary/${diaryId}/quantity`)
            .send({})
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
        expect(updateDiaryItemQuantity).not.toHaveBeenCalled();
    });

    it('should return 404 when item not found or owned by another user', async () => {
        vi.mocked(updateDiaryItemQuantity).mockRejectedValue(new AppError('Diary entry not found', 404));

        const res = await request(app)
            .patch(`/api/v1/diary/${diaryId}/quantity`)
            .send({ quantity: 10 })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(404);
    });

    it('should return 500 on unexpected service error', async () => {
        vi.mocked(updateDiaryItemQuantity).mockRejectedValue(new Error('DB down'));

        const res = await request(app)
            .patch(`/api/v1/diary/${diaryId}/quantity`)
            .send({ quantity: 10 })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(500);
        expect(res.body.message).not.toContain('DB down');
    });
});

describe('POST /api/v1/diary/copy-meal', () => {
    const body = {
        sourceDate: '2026-12-01',
        sourceMealType: 'LUNCH',
        targetDate: '2026-12-02',
        targetMealType: 'BREAKFAST',
        isEaten: false,
    };

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should return 201 with the number of copied items', async () => {
        vi.mocked(copyMealService).mockResolvedValue(3);

        const res = await request(app)
            .post('/api/v1/diary/copy-meal')
            .send(body)
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(201);
        expect(res.body.copiedCount).toBe(3);
    });

    it('should use the user id from the token, not from the body', async () => {
        vi.mocked(copyMealService).mockResolvedValue(1);

        await request(app)
            .post('/api/v1/diary/copy-meal')
            .send({ ...body, userId })
            .set('Cookie', ['token=' + token]);

        expect(copyMealService).toHaveBeenCalledWith(expect.objectContaining({ userId: tokenUserId }));
    });

    it('should allow copying to another meal on the same day', async () => {
        vi.mocked(copyMealService).mockResolvedValue(1);

        const res = await request(app)
            .post('/api/v1/diary/copy-meal')
            .send({ ...body, targetDate: body.sourceDate })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(201);
    });

    it('should return 400 when copying a meal onto itself', async () => {
        const res = await request(app)
            .post('/api/v1/diary/copy-meal')
            .send({ ...body, targetDate: body.sourceDate, targetMealType: body.sourceMealType })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
        expect(copyMealService).not.toHaveBeenCalled();
    });

    it('should return 400 for an unknown meal type', async () => {
        const res = await request(app)
            .post('/api/v1/diary/copy-meal')
            .send({ ...body, targetMealType: 'SUPPER' })
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(400);
    });

    it('should return 404 when the source meal is empty', async () => {
        vi.mocked(copyMealService).mockRejectedValue(new AppError('Meal to copy is empty', 404));

        const res = await request(app)
            .post('/api/v1/diary/copy-meal')
            .send(body)
            .set('Cookie', ['token=' + token]);

        expect(res.status).toBe(404);
    });

    it('should return 401 when user is not logged in', async () => {
        const res = await request(app).post('/api/v1/diary/copy-meal').send(body);

        expect(res.status).toBe(401);
    });
});
