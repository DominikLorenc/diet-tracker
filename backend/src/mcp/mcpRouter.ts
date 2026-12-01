import { NextFunction, Request, Response, Router } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { oauthProvider } from '../oauth/oauthProvider';
import { MCP_URL } from '../oauth/oauthConfig';
import { hashToken } from '../utils/hashToken';
import { createApiClient } from './apiClient';
import { createMcpServer } from './mcpServer';

const router = Router();

// No token (or a bad one) -> 401 with WWW-Authenticate pointing at the resource metadata.
// That header is how claude.ai discovers where to start the OAuth flow.
router.use(
    requireBearerAuth({
        verifier: oauthProvider,
        resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(MCP_URL),
    }),
);

// Stateless Streamable HTTP: every POST is a complete JSON-RPC exchange, no session to keep.
// That fits Render's free tier, which may restart the process between two requests.
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    const auth = req.auth;
    if (!auth) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
    }
    try {
        const server = createMcpServer(createApiClient(auth.token), hashToken(auth.token));
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });
        res.on('close', () => {
            void transport.close();
            void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    } catch (error) {
        next(error);
    }
});

// GET (server-sent event stream) and DELETE (end session) only make sense with sessions.
router.all('/', (_req: Request, res: Response) => {
    res.status(405)
        .set('Allow', 'POST')
        .json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
});

export default router;
