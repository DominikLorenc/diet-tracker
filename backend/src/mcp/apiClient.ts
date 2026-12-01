import { z } from 'zod';
import { loopbackApiUrl } from '../oauth/oauthConfig';

const REQUEST_TIMEOUT_MS = 30_000;

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

type RequestOptions = { method: 'GET' } | { method: 'POST'; body: object };

export type CallApi = <T>(path: string, schema: z.ZodType<T>, options?: RequestOptions) => Promise<ApiResult<T>>;

const apiErrorSchema = z.object({ message: z.string() });

// Every error is phrased for the model: what went wrong and what to do next.
const describeHttpError = async (response: Response): Promise<string> => {
    if (response.status === 401) {
        return 'The connection to the diet tracker expired or was revoked. Ask the user to reconnect the diet tracker connector.';
    }
    if (response.status === 403) {
        return 'This connection is not allowed to do this (it may be read-only). Ask the user to reconnect the connector and allow adding to the diary.';
    }
    if (response.status === 400) {
        // Pass the validation message through, so the model can fix its call.
        const apiError = apiErrorSchema.safeParse(await response.json());
        return `Invalid request: ${apiError.success ? apiError.data.message : 'bad input'}`;
    }
    return `Diet tracker API returned status ${response.status}`;
};

// One client per MCP request, bound to the caller's own token: the tools call the REST API
// as that user, so the existing auth middleware (scopes, default deny) applies unchanged.
export const createApiClient =
    (token: string): CallApi =>
    async (path, schema, options = { method: 'GET' }) => {
        let response: Response;
        try {
            response = await fetch(`${loopbackApiUrl()}${path}`, {
                method: options.method,
                headers: {
                    Authorization: `Bearer ${token}`,
                    ...(options.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
                },
                body: options.method === 'POST' ? JSON.stringify(options.body) : undefined,
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
        } catch {
            return {
                ok: false,
                error: 'The diet tracker server did not answer. Wait a moment and call the tool again.',
            };
        }

        if (!response.ok) {
            return { ok: false, error: await describeHttpError(response) };
        }

        // The response is validated before it reaches the model — never trust the API blindly.
        const parsed = schema.safeParse(await response.json());
        return parsed.success
            ? { ok: true, data: parsed.data }
            : { ok: false, error: 'Diet tracker API returned an unexpected response shape' };
    };
