import { describe, it, expect } from 'vitest';
import { generateApiToken } from '../utils/generateApiToken';
import { hashToken } from '../utils/hashToken';

describe('generateApiToken', () => {
    it('should start with the dt_ prefix', () => {
        const { token } = generateApiToken();

        expect(token.startsWith('dt_')).toBe(true);
    });

    it('should contain 32 random bytes encoded as base64url (43 chars after the prefix)', () => {
        const { token } = generateApiToken();

        expect(token.slice(3)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    });

    it('should hash the whole token, prefix included', () => {
        const { token, tokenHash } = generateApiToken();

        expect(tokenHash).toBe(hashToken(token));
    });

    it('should never return the plain token as the hash', () => {
        const { token, tokenHash } = generateApiToken();

        expect(tokenHash).not.toBe(token);
    });

    it('should generate a different token every time', () => {
        const first = generateApiToken();
        const second = generateApiToken();

        expect(first.token).not.toBe(second.token);
    });
});
