import crypto from 'node:crypto';
import { Response } from 'express';
import { AuthorizationParams, OAuthServerProvider } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import {
    InvalidClientMetadataError,
    InvalidGrantError,
    InvalidTokenError,
} from '@modelcontextprotocol/sdk/server/auth/errors.js';
import {
    OAuthClientInformationFull,
    OAuthTokenRevocationRequest,
    OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import { ApiTokenScope } from '../generated/prisma';
import { createApiTokenService, findActiveApiTokenByHash, revokeApiTokenByHash } from '../services/apiTokenService';
import { findOAuthClient, saveOAuthClient } from '../services/oauthClientService';
import { hashToken } from '../utils/hashToken';
import {
    issueAuthorizationCode,
    peekAuthorizationCode,
    storePendingAuthorization,
    takeAuthorizationCode,
} from './authorizationStore';
import { OAUTH_SCOPES, consentPageUrl, isAllowedRedirectUri } from './oauthConfig';

const TOKEN_NAME_MAX_LENGTH = 100;

const OAUTH_SCOPE_BY_API_SCOPE: Record<ApiTokenScope, string> = {
    [ApiTokenScope.DIARY_READ]: OAUTH_SCOPES.read,
    [ApiTokenScope.DIARY_WRITE]: OAUTH_SCOPES.write,
};

const toOAuthScopes = (scopes: ApiTokenScope[]): string[] => scopes.map((scope) => OAUTH_SCOPE_BY_API_SCOPE[scope]);

const secondsUntil = (date: Date): number => Math.max(0, Math.floor((date.getTime() - Date.now()) / 1000));

export const clientDisplayName = (client: OAuthClientInformationFull): string => client.client_name ?? 'Unknown app';

const clientsStore: OAuthRegisteredClientsStore = {
    getClient: (clientId) => findOAuthClient(clientId),

    // The SDK's own id generation is turned off (see oauthRouter), so the id is created here, typed.
    registerClient: async (metadata) => {
        const rejectedUris = metadata.redirect_uris.filter((uri) => !isAllowedRedirectUri(uri));
        if (rejectedUris.length > 0) {
            // Logged so a new legitimate client (its exact callback URL) can be spotted in the Render logs.
            console.error('[oauth] rejected client registration, redirect_uris:', rejectedUris);
            throw new InvalidClientMetadataError(
                'This server only accepts the Claude and ChatGPT connectors and local clients',
            );
        }
        const client: OAuthClientInformationFull = {
            ...metadata,
            client_id: crypto.randomUUID(),
            client_id_issued_at: Math.floor(Date.now() / 1000),
        };
        await saveOAuthClient(client);
        return client;
    },
};

// The access token IS a regular "dt_" api token: same hashing, scopes, expiry, and it shows up
// (and can be revoked) on the profile page next to the tokens the user created by hand.
export const oauthProvider: OAuthServerProvider = {
    clientsStore,

    // Step 1: park the request server-side and send the user to the consent page on the frontend.
    authorize: async (client: OAuthClientInformationFull, params: AuthorizationParams, res: Response) => {
        const requestId = storePendingAuthorization({
            clientId: client.client_id,
            clientName: clientDisplayName(client),
            redirectUri: params.redirectUri,
            codeChallenge: params.codeChallenge,
            state: params.state,
        });
        res.redirect(302, consentPageUrl(requestId));
    },

    // Step 3a: the SDK checks PKCE (code_verifier vs this challenge) before the exchange.
    challengeForAuthorizationCode: async (client, code) => {
        const grant = peekAuthorizationCode(code);
        if (!grant || grant.clientId !== client.client_id) {
            throw new InvalidGrantError('Invalid authorization code');
        }
        return grant.codeChallenge;
    },

    // Step 3b: one-shot code -> long-lived access token.
    exchangeAuthorizationCode: async (client, code, _codeVerifier, redirectUri): Promise<OAuthTokens> => {
        const grant = takeAuthorizationCode(code);
        if (!grant || grant.clientId !== client.client_id) {
            throw new InvalidGrantError('Invalid authorization code');
        }
        if (redirectUri !== undefined && redirectUri !== grant.redirectUri) {
            throw new InvalidGrantError('redirect_uri does not match the authorization request');
        }

        const tokenName = `Claude connector (${clientDisplayName(client)})`.slice(0, TOKEN_NAME_MAX_LENGTH);
        const { token, apiToken } = await createApiTokenService(grant.userId, tokenName, grant.canWriteDiary);

        return {
            access_token: token,
            token_type: 'Bearer',
            expires_in: secondsUntil(apiToken.expiresAt),
            scope: toOAuthScopes(apiToken.scopes).join(' '),
        };
    },

    // No refresh tokens are issued: when the access token expires, the client asks the user to connect again.
    exchangeRefreshToken: async () => {
        throw new InvalidGrantError('Refresh tokens are not supported, authorize again');
    },

    verifyAccessToken: async (token: string): Promise<AuthInfo> => {
        const apiToken = await findActiveApiTokenByHash(hashToken(token));
        if (!apiToken) {
            throw new InvalidTokenError('Invalid or expired token');
        }
        return {
            token,
            clientId: 'diet-tracker',
            scopes: toOAuthScopes(apiToken.scopes),
            expiresAt: Math.floor(apiToken.expiresAt.getTime() / 1000),
        };
    },

    revokeToken: async (_client: OAuthClientInformationFull, request: OAuthTokenRevocationRequest) => {
        await revokeApiTokenByHash(hashToken(request.token));
    },
};

// Step 2 (called by the consent endpoint): the logged-in user approved, mint a code for the client.
export const approvePendingAuthorization = (
    pending: { clientId: string; redirectUri: string; codeChallenge: string; state?: string },
    userId: string,
    canWriteDiary: boolean,
): string => {
    const code = issueAuthorizationCode({
        clientId: pending.clientId,
        redirectUri: pending.redirectUri,
        codeChallenge: pending.codeChallenge,
        userId,
        canWriteDiary,
    });
    const redirect = new URL(pending.redirectUri);
    redirect.searchParams.set('code', code);
    if (pending.state) redirect.searchParams.set('state', pending.state);
    return redirect.href;
};

// The user said no: per OAuth the client still gets a redirect, with error=access_denied.
export const denyPendingAuthorization = (pending: { redirectUri: string; state?: string }): string => {
    const redirect = new URL(pending.redirectUri);
    redirect.searchParams.set('error', 'access_denied');
    if (pending.state) redirect.searchParams.set('state', pending.state);
    return redirect.href;
};
