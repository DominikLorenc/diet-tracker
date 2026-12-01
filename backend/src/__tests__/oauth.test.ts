import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import app from '../app';
import { OAuthClientInformationFull } from '@modelcontextprotocol/sdk/shared/auth.js';
import { findOAuthClient, saveOAuthClient } from '../services/oauthClientService';
import { createApiTokenService, findActiveApiTokenByHash } from '../services/apiTokenService';
import { ApiTokenScope } from '../generated/prisma';

process.env.JWT_SECRET = 'test-secret';

vi.mock('../services/oauthClientService');
vi.mock('../services/apiTokenService');

const userId = crypto.randomUUID();
const cookie = `token=${jwt.sign({ id: userId, role: 'USER' }, 'test-secret')}`;
const redirectUri = 'https://claude.ai/api/mcp/auth_callback';
const client: OAuthClientInformationFull = {
    client_id: crypto.randomUUID(),
    client_name: 'Claude',
    redirect_uris: [redirectUri],
    token_endpoint_auth_method: 'none',
};
const verifier = crypto.randomBytes(32).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

// Runs /authorize and returns the pending request id from the consent page redirect.
const startAuthorization = async (): Promise<string> => {
    const res = await request(app).get('/authorize').query({
        response_type: 'code',
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: 'state-1',
    });
    expect(res.status).toBe(302);
    const requestId = new URL(res.headers.location).searchParams.get('request');
    expect(requestId).toBeTruthy();
    return requestId ?? '';
};

const approve = async (requestId: string, canWriteDiary = false): Promise<string> => {
    const res = await request(app)
        .post(`/api/v1/oauth/requests/${requestId}/approve`)
        .set('Cookie', cookie)
        .send({ canWriteDiary });
    expect(res.status).toBe(200);
    return new URL(res.body.redirectTo).searchParams.get('code') ?? '';
};

const exchange = (code: string, codeVerifier = verifier) =>
    request(app).post('/token').type('form').send({
        grant_type: 'authorization_code',
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri,
        client_id: client.client_id,
    });

describe('OAuth for the claude.ai connector', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(findOAuthClient).mockResolvedValue(client);
        vi.mocked(createApiTokenService).mockResolvedValue({
            token: 'dt_issued',
            apiToken: {
                id: crypto.randomUUID(),
                name: 'Claude connector (Claude)',
                createdAt: new Date(),
                expiresAt: new Date(Date.now() + 3600_000),
                lastUsedAt: null,
                revokedAt: null,
                scopes: [ApiTokenScope.DIARY_READ],
            },
        });
    });

    it('should refuse to register a client with a foreign redirect_uri', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await request(app)
            .post('/register')
            .send({ redirect_uris: ['https://evil.example/callback'], token_endpoint_auth_method: 'none' });

        expect(res.status).toBe(400);
        expect(saveOAuthClient).not.toHaveBeenCalled();
    });

    it('should register the claude.ai connector', async () => {
        const res = await request(app)
            .post('/register')
            .send({ redirect_uris: [redirectUri], token_endpoint_auth_method: 'none' });

        expect(res.status).toBe(201);
        expect(saveOAuthClient).toHaveBeenCalledOnce();
    });

    it('should register the ChatGPT connector', async () => {
        const res = await request(app)
            .post('/register')
            .send({
                redirect_uris: ['https://chatgpt.com/connector/oauth/N20U9wmYE2DP'],
                token_endpoint_auth_method: 'none',
            });

        expect(res.status).toBe(201);
    });

    it.each([
        'https://chatgpt.com/connector/oauth/../../evil',
        'https://chatgpt.com/connector/oauth/abc?next=https://evil.example',
        'https://chatgpt.com.evil.example/connector/oauth/abc',
        'http://chatgpt.com/connector/oauth/abc',
    ])('should refuse a look-alike ChatGPT redirect_uri: %s', async (uri) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await request(app)
            .post('/register')
            .send({ redirect_uris: [uri], token_endpoint_auth_method: 'none' });

        expect(res.status).toBe(400);
    });

    it('should issue an api token for the approving user after a valid PKCE exchange', async () => {
        const code = await approve(await startAuthorization());

        const res = await exchange(code);

        expect(res.status).toBe(200);
        expect(res.body.access_token).toBe('dt_issued');
        expect(createApiTokenService).toHaveBeenCalledWith(userId, 'Claude connector (Claude)', false);
    });

    it('should reject a wrong code_verifier and a replayed code', async () => {
        const code = await approve(await startAuthorization());

        expect((await exchange(code, 'x'.repeat(43))).status).toBe(400);
        expect((await exchange(code)).status).toBe(200);
        expect((await exchange(code)).status).toBe(400);
    });

    it('should not let an api token approve a connection (no privilege escalation)', async () => {
        vi.mocked(findActiveApiTokenByHash).mockResolvedValue({
            id: crypto.randomUUID(),
            userId,
            scopes: [ApiTokenScope.DIARY_READ],
            expiresAt: new Date(Date.now() + 3600_000),
        });
        const requestId = await startAuthorization();

        const res = await request(app)
            .post(`/api/v1/oauth/requests/${requestId}/approve`)
            .set('Authorization', 'Bearer dt_read_only')
            .send({ canWriteDiary: true });

        expect(res.status).toBe(403);
    });

    it('should answer /mcp without a token with 401 and the resource metadata link', async () => {
        const res = await request(app).post('/mcp').send({});

        expect(res.status).toBe(401);
        expect(res.headers['www-authenticate']).toContain('resource_metadata=');
    });
});
