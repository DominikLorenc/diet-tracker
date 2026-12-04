import { registry, errorSchema } from '../swagger';
import { z } from 'zod';
import { decimalString } from './sharedSchemas';
import { MIN_WEIGHT_KG, MAX_WEIGHT_KG, MAX_RANGE_DAYS } from '../schemas/weight';

const errorContent = { 'application/json': { schema: errorSchema } };

// Documented input shapes. The runtime schemas transform "YYYY-MM-DD" into Date,
// which OpenAPI cannot describe, so the docs state the wire format directly.
const weightBodySchema = z.object({
    date: z.iso.date().openapi({ example: '2026-12-04', description: "The client's LOCAL calendar day" }),
    weight: z.number().min(MIN_WEIGHT_KG).max(MAX_WEIGHT_KG).openapi({ example: 82.4 }),
});

const weightRangeQuerySchema = z.object({
    from: z.iso.date().openapi({ example: '2026-11-04' }),
    to: z.iso
        .date()
        .openapi({ example: '2026-12-04', description: `Inclusive; at most ${MAX_RANGE_DAYS} days after \`from\`` }),
});

const weightEntryResponseSchema = z.object({
    id: z.uuid(),
    userId: z.uuid(),
    // DATE column, serialized as UTC midnight
    date: z.iso.datetime(),
    weight: decimalString,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
});

registry.registerPath({
    method: 'post',
    path: '/weight',
    tags: ['Weight'],
    summary: 'Save the weight for a day (overwrites that day if it already has an entry)',
    security: [{ cookieAuth: [] }],
    request: {
        body: { content: { 'application/json': { schema: weightBodySchema } } },
    },
    responses: {
        200: {
            description: 'Weight saved',
            content: {
                'application/json': {
                    schema: z.object({
                        message: z.string(),
                        weightEntry: weightEntryResponseSchema,
                    }),
                },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'get',
    path: '/weight',
    tags: ['Weight'],
    summary: 'Get weight entries in a date range, oldest first',
    security: [{ cookieAuth: [] }],
    request: {
        query: weightRangeQuerySchema,
    },
    responses: {
        200: {
            description: 'Weight entries in range',
            content: {
                'application/json': {
                    schema: z.object({
                        message: z.string(),
                        weightEntries: z.array(weightEntryResponseSchema),
                    }),
                },
            },
        },
        400: { description: 'Validation error', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});
