import { z } from 'zod';

export const foodSearchQuerySchema = z.object({
    query: z.string().trim().min(2, 'query must have at least 2 characters').max(100),
});
