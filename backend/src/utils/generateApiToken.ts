import crypto from 'node:crypto';
import { hashToken } from './hashToken';

// Prefix makes leaked tokens easy to recognise (e.g. by secret scanners).
const API_TOKEN_PREFIX = 'dt_';

type GeneratedApiToken = {
    token: string; // shown to the user once, never stored
    tokenHash: string; // stored in the database
};

export const generateApiToken = (): GeneratedApiToken => {
    const randomPart = crypto.randomBytes(32).toString('base64url');
    const token = `${API_TOKEN_PREFIX}${randomPart}`;

    // Hash the whole token (prefix included) — the auth middleware hashes the header value 1:1.
    const tokenHash = hashToken(token);

    return { token, tokenHash };
};
