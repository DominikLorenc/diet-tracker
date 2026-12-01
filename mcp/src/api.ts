import { z } from "zod";
import { config } from "./config.js";

// Render's free tier sleeps when idle; the first request can take 30-50 s while it wakes up.
const REQUEST_TIMEOUT_MS = 60_000;

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

type RequestOptions = { method: "GET" } | { method: "POST"; body: object };

const apiErrorSchema = z.object({ message: z.string() });

// Every error is phrased for the model: what went wrong and what to do next.
const describeHttpError = async (response: Response): Promise<string> => {
  if (response.status === 401) {
    return "The diet tracker api token is invalid, expired or revoked. Ask the user to create a new token and update DIET_API_TOKEN.";
  }
  if (response.status === 403) {
    return "The api token is not allowed to do this (it may be read-only). Ask the user to create a token with diary write permission.";
  }
  if (response.status === 400) {
    // Pass the validation message through, so the model can fix its call.
    const apiError = apiErrorSchema.safeParse(await response.json());
    return `Invalid request: ${apiError.success ? apiError.data.message : "bad input"}`;
  }
  return `Diet tracker API returned status ${response.status}`;
};

const describeNetworkError = (error: Error): string =>
  error.name === "TimeoutError"
    ? "The diet tracker server did not answer in time — it is probably waking up after being idle. Wait a moment and call the tool again."
    : "Could not reach the diet tracker server. Check that it is running and DIET_API_URL is correct.";

// One place for auth, timeouts, error wording and response validation.
// The response is validated before it reaches the model — never trust the API blindly.
export const callApi = async <T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions = { method: "GET" },
): Promise<ApiResult<T>> => {
  let response: Response;
  try {
    response = await fetch(`${config.DIET_API_URL}${path}`, {
      method: options.method,
      headers: {
        Authorization: `Bearer ${config.DIET_API_TOKEN}`,
        ...(options.method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      body: options.method === "POST" ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? describeNetworkError(error) : "Unknown network error" };
  }

  if (!response.ok) {
    return { ok: false, error: await describeHttpError(response) };
  }

  const parsed = schema.safeParse(await response.json());
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, error: "Diet tracker API returned an unexpected response shape" };
};
