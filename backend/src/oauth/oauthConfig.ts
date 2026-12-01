// Public URLs of the OAuth / MCP setup. Render sets RENDER_EXTERNAL_URL automatically.
const apiBaseUrl = process.env.RENDER_EXTERNAL_URL ?? process.env.PUBLIC_API_URL ?? 'http://localhost:4000';
const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';

// The issuer doubles as the base of /authorize, /token, /register and the .well-known metadata.
export const ISSUER_URL = new URL(apiBaseUrl);
export const MCP_URL = new URL('/mcp', ISSUER_URL);

// The consent page lives on the frontend, where the user is logged in (first-party cookie).
export const consentPageUrl = (requestId: string): string => {
    const url = new URL('/oauth/consent', frontendUrl);
    url.searchParams.set('request', requestId);
    return url.href;
};

// OAuth scope strings advertised to clients. They map 1:1 onto ApiTokenScope.
export const OAUTH_SCOPES = { read: 'diary:read', write: 'diary:write' } as const;

// Only these apps (Claude, ChatGPT) may register. Anyone can call /register (it's public by design), so without
// this list an attacker could register their own redirect_uri and phish a user into granting access.
const ALLOWED_REDIRECT_URIS = new Set([
    'https://claude.ai/api/mcp/auth_callback',
    'https://claude.com/api/mcp/auth_callback',
]);
// ChatGPT gives every connector its own callback: https://chatgpt.com/connector/oauth/<connector id>.
// Anchored and strict: exact host and path, the id is only letters, digits, "_" and "-".
const CHATGPT_CONNECTOR_REDIRECT = /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]+$/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// Loopback is allowed for local clients (Claude Code, MCP Inspector): only an app on
// the user's own machine can receive a redirect to localhost.
export const isAllowedRedirectUri = (uri: string): boolean => {
    if (ALLOWED_REDIRECT_URIS.has(uri) || CHATGPT_CONNECTOR_REDIRECT.test(uri)) return true;
    if (!URL.canParse(uri)) return false;
    const { protocol, hostname } = new URL(uri);
    return protocol === 'http:' && LOOPBACK_HOSTS.has(hostname);
};

// The MCP tools call this same server's REST API over loopback, so every call
// passes the exact same token auth and scope checks as an external client.
export const loopbackApiUrl = (): string => `http://127.0.0.1:${process.env.PORT ?? 4000}/api/v1`;
