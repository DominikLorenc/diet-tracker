import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '../generated/prisma';
import prisma from '../lib/prisma';
import { createUserRecipe } from '../services/userRecipeService';
import { AppError } from '../utils/AppError';

vi.mock('../lib/prisma', () => ({
    default: {
        userRecipe: {
            create: vi.fn(),
        },
    },
}));

const userId = 'b1c2d3e4-0000-4000-8000-000000000001';
const productId = 'e87f94c7-0e0c-46ab-90a2-6537a30fa688';

const uniqueViolation = () =>
    new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' });

describe('createUserRecipe', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('should throw a 409 AppError when the user already has a recipe with this name', async () => {
        vi.mocked(prisma.userRecipe.create).mockRejectedValue(uniqueViolation());

        const promise = createUserRecipe(userId, 'Obiad', [{ productId, quantity: 100 }], []);

        await expect(promise).rejects.toBeInstanceOf(AppError);
        await expect(promise).rejects.toMatchObject({ statusCode: 409 });
    });

    it('should rethrow unknown errors unchanged', async () => {
        const dbDown = new Error('connection lost');
        vi.mocked(prisma.userRecipe.create).mockRejectedValue(dbDown);

        await expect(createUserRecipe(userId, 'Obiad', [{ productId, quantity: 100 }], [])).rejects.toBe(dbDown);
    });
});
