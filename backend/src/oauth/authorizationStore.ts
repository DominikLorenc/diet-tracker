import crypto from 'node:crypto';
import { hashToken } from '../utils/hashToken';

// Short-lived OAuth state lives in memory: the whole login → consent → token dance takes
// a minute. A restart in between only means "connect again", so no database table is needed.
const PENDING_REQUEST_TTL_MS = 10 * 60 * 1000;
const AUTHORIZATION_CODE_TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 100;

// What /authorize received from the client, kept server-side. The consent page only gets an
// opaque id, so nothing (redirect_uri, PKCE challenge) can be tampered with on the way.
export type PendingAuthorization = {
    clientId: string;
    clientName: string;
    redirectUri: string;
    codeChallenge: string;
    state?: string;
};

export type AuthorizationCode = {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    userId: string;
    // The user's choice on the consent page; read access is always granted.
    canWriteDiary: boolean;
};

type Expiring<T> = { value: T; expiresAt: number };

const createExpiringMap = <T>(ttlMs: number) => {
    const entries = new Map<string, Expiring<T>>();

    const removeExpired = () => {
        const now = Date.now();
        for (const [key, entry] of entries) {
            if (entry.expiresAt <= now) entries.delete(key);
        }
    };

    const set = (key: string, value: T) => {
        removeExpired();
        // Caps memory if someone spams /authorize: the oldest entry goes first.
        if (entries.size >= MAX_ENTRIES) {
            const oldestKey = entries.keys().next().value;
            if (oldestKey) entries.delete(oldestKey);
        }
        entries.set(key, { value, expiresAt: Date.now() + ttlMs });
    };

    const get = (key: string): T | null => {
        const entry = entries.get(key);
        return entry && entry.expiresAt > Date.now() ? entry.value : null;
    };

    // One-shot read: the entry is gone after the first use (a code can't be replayed).
    const take = (key: string): T | null => {
        const value = get(key);
        entries.delete(key);
        return value;
    };

    return { set, get, take };
};

const pendingAuthorizations = createExpiringMap<PendingAuthorization>(PENDING_REQUEST_TTL_MS);
// Keyed by the code's hash, like api tokens: a memory dump doesn't hand out usable codes.
const authorizationCodes = createExpiringMap<AuthorizationCode>(AUTHORIZATION_CODE_TTL_MS);

export const storePendingAuthorization = (request: PendingAuthorization): string => {
    const requestId = crypto.randomUUID();
    pendingAuthorizations.set(requestId, request);
    return requestId;
};

export const getPendingAuthorization = (requestId: string) => pendingAuthorizations.get(requestId);

export const takePendingAuthorization = (requestId: string) => pendingAuthorizations.take(requestId);

export const issueAuthorizationCode = (grant: AuthorizationCode): string => {
    const code = crypto.randomBytes(32).toString('base64url');
    authorizationCodes.set(hashToken(code), grant);
    return code;
};

// Read without consuming: the SDK first asks for the PKCE challenge, then exchanges the code.
export const peekAuthorizationCode = (code: string) => authorizationCodes.get(hashToken(code));

export const takeAuthorizationCode = (code: string) => authorizationCodes.take(hashToken(code));
