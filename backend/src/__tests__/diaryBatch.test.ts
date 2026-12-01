import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app';
import { previewDiaryBatch, saveDiaryBatch } from '../services/diaryBatchService';
import { MAX_DIARY_BATCH_ITEMS } from '../schemas/diarySchema';

process.env.JWT_SECRET = 'test-secret';

vi.mock('../services/diaryBatchService');

const userId = crypto.randomUUID();
const otherUserId = crypto.randomUUID();
const cookie = 'token=' + jwt.sign({ id: userId, role: 'USER' }, process.env.JWT_SECRET!);
const productId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa601';
const recipeId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa602';

const validItem = { date: '2026-12-02', mealType: 'BREAKFAST', productId, quantity: 120, isEaten: true };

describe('POST /api/v1/diary/batch', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(saveDiaryBatch).mockResolvedValue(1);
    });

    it('should return 201 with the number of added items', async () => {
        const res = await request(app)
            .post('/api/v1/diary/batch')
            .set('Cookie', [cookie])
            .send({ items: [validItem] });

        expect(res.status).toBe(201);
        expect(res.body.created).toBe(1);
    });

    it('should save for the logged-in user, ignoring a userId sent in the body', async () => {
        await request(app)
            .post('/api/v1/diary/batch')
            .set('Cookie', [cookie])
            .send({ userId: otherUserId, items: [{ ...validItem, userId: otherUserId }] });

        expect(saveDiaryBatch).toHaveBeenCalledWith([validItem], userId);
    });

    it.each([
        ['no items', { items: [] }],
        ['too many items', { items: Array.from({ length: MAX_DIARY_BATCH_ITEMS + 1 }, () => validItem) }],
        ['both a product and a recipe', { items: [{ ...validItem, recipeId }] }],
        ['no food at all', { items: [{ ...validItem, productId: undefined }] }],
        ['zero grams', { items: [{ ...validItem, quantity: 0 }] }],
        ['an absurd amount', { items: [{ ...validItem, quantity: 100000 }] }],
        ['a bad date', { items: [{ ...validItem, date: 'tomorrow' }] }],
        ['an unknown meal', { items: [{ ...validItem, mealType: 'BRUNCH' }] }],
    ])('should return 400 for %s', async (_label, body) => {
        const res = await request(app).post('/api/v1/diary/batch').set('Cookie', [cookie]).send(body);

        expect(res.status).toBe(400);
        expect(saveDiaryBatch).not.toHaveBeenCalled();
    });

    it('should return 401 when the user is not logged in', async () => {
        const res = await request(app)
            .post('/api/v1/diary/batch')
            .send({ items: [validItem] });

        expect(res.status).toBe(401);
    });
});

describe('POST /api/v1/diary/batch/preview', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should return the preview without saving anything', async () => {
        const macros = { calories: 171.6, protein: 15.1, carbs: 0, fat: 0 };
        vi.mocked(previewDiaryBatch).mockResolvedValue({
            items: [{ ...validItem, mealType: 'BREAKFAST', name: 'Jajko kurze', macros }],
            days: [{ date: '2026-12-02', totals: macros }],
        });

        const res = await request(app)
            .post('/api/v1/diary/batch/preview')
            .set('Cookie', [cookie])
            .send({ items: [validItem] });

        expect(res.status).toBe(200);
        expect(res.body.items[0].name).toBe('Jajko kurze');
        expect(previewDiaryBatch).toHaveBeenCalledWith([validItem], userId);
        expect(saveDiaryBatch).not.toHaveBeenCalled();
    });
});
