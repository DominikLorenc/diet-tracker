import { z } from 'zod';
import { ApiResult } from '../apiClient';

export const macroTotalsSchema = z.object({
    calories: z.number(),
    protein: z.number(),
    carbs: z.number(),
    fat: z.number(),
});

export const mealTypeSchema = z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']);

export const isoDate = (field: string) => z.iso.date({ error: `${field} must be YYYY-MM-DD, e.g. 2026-11-30` });

export const textResult = (data: object) => ({
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
});

export const errorResult = (message: string) => ({
    isError: true,
    content: [{ type: 'text' as const, text: message }],
});

// Turns an API result into a tool result: data as JSON, or a readable error for the model.
export const toToolResult = <T>(result: ApiResult<T>, select: (data: T) => object) =>
    result.ok ? textResult(select(result.data)) : errorResult(result.error);

export const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
