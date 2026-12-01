import { z } from 'zod';

const API_TOKEN_NAME_MAX_LENGTH = 100;

export const createApiTokenSchema = z.object({
    // trim() runs before min(1), so a whitespace-only name becomes "" and is rejected.
    name: z
        .string()
        .trim()
        .min(1, 'Token name is required')
        .max(API_TOKEN_NAME_MAX_LENGTH, `Token name cannot exceed ${API_TOKEN_NAME_MAX_LENGTH} characters`),
    // Opt-in: a token may add items to the diary. Never edit, delete or anything else.
    canWriteDiary: z.boolean().default(false),
});

export const apiTokenIdSchema = z.uuid();
