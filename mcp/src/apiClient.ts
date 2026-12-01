import { config } from "./config.js";

// Render's free tier sleeps when idle; the first request can take 30-50 s while it wakes up.
const REQUEST_TIMEOUT_MS = 60_000;

// Every request carries the read-only api token — no login, no session, no password.
export const apiGet = async (path: string): Promise<Response> =>
  fetch(`${config.DIET_API_URL}${path}`, {
    headers: { Authorization: `Bearer ${config.DIET_API_TOKEN}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

export const isTimeoutError = (error: Error) => error.name === "TimeoutError";
