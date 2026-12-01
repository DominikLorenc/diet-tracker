import { registry, errorSchema } from '../swagger';
import { approveOAuthRequestSchema } from '../schemas/oauthConsentSchema';
import { z } from 'zod';

const errorContent = { 'application/json': { schema: errorSchema } };
const params = z.object({ id: z.uuid() });
const redirectContent = { 'application/json': { schema: z.object({ redirectTo: z.string() }) } };

registry.registerPath({
    method: 'get',
    path: '/oauth/requests/{id}',
    tags: ['OAuth consent'],
    summary: 'Show a pending connection request (which app asks for access)',
    security: [{ cookieAuth: [] }],
    request: { params },
    responses: {
        200: {
            description: 'Pending request',
            content: {
                'application/json': { schema: z.object({ clientName: z.string(), redirectHost: z.string() }) },
            },
        },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Unknown or expired request', content: errorContent },
    },
});

registry.registerPath({
    method: 'post',
    path: '/oauth/requests/{id}/approve',
    tags: ['OAuth consent'],
    summary: 'Approve a connection request; returns where to send the browser (with the code)',
    security: [{ cookieAuth: [] }],
    request: { params, body: { content: { 'application/json': { schema: approveOAuthRequestSchema } } } },
    responses: {
        200: { description: 'Approved', content: redirectContent },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Unknown or expired request', content: errorContent },
    },
});

registry.registerPath({
    method: 'post',
    path: '/oauth/requests/{id}/deny',
    tags: ['OAuth consent'],
    summary: 'Deny a connection request; returns where to send the browser (with error=access_denied)',
    security: [{ cookieAuth: [] }],
    request: { params },
    responses: {
        200: { description: 'Denied', content: redirectContent },
        401: { description: 'Unauthorized', content: errorContent },
        404: { description: 'Unknown or expired request', content: errorContent },
    },
});
