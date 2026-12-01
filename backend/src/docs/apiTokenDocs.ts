import { registry, errorSchema } from '../swagger';
import { createApiTokenSchema } from '../schemas/apiTokenSchema';
import { z } from 'zod';

const errorContent = { 'application/json': { schema: errorSchema } };

const apiTokenSchema = z.object({
    id: z.string(),
    name: z.string(),
    createdAt: z.string(),
    expiresAt: z.string(),
    lastUsedAt: z.string().nullable(),
    revokedAt: z.string().nullable(),
    scopes: z.array(z.enum(['DIARY_READ', 'DIARY_WRITE'])),
});

registry.registerPath({
    method: 'post',
    path: '/api-tokens',
    tags: ['Api tokens'],
    summary: 'Create a read-only personal access token (the plain token is returned only once)',
    security: [{ cookieAuth: [] }],
    request: {
        body: { content: { 'application/json': { schema: createApiTokenSchema } } },
    },
    responses: {
        201: {
            description: 'Api token created',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), token: z.string(), apiToken: apiTokenSchema }),
                },
            },
        },
        400: { description: 'Invalid token name', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'get',
    path: '/api-tokens',
    tags: ['Api tokens'],
    summary: "List the current user's api tokens (without hashes)",
    security: [{ cookieAuth: [] }],
    responses: {
        200: {
            description: 'Api tokens',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), apiTokens: z.array(apiTokenSchema) }),
                },
            },
        },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'delete',
    path: '/api-tokens/{id}',
    tags: ['Api tokens'],
    summary: 'Revoke an api token',
    security: [{ cookieAuth: [] }],
    request: {
        params: z.object({ id: z.uuid() }),
    },
    responses: {
        200: {
            description: 'Api token revoked',
            content: {
                'application/json': {
                    schema: z.object({ message: z.string(), apiToken: apiTokenSchema }),
                },
            },
        },
        400: { description: 'Invalid id', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Api token not found', content: errorContent },
    },
});
