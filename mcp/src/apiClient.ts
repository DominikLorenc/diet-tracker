import { config } from "./config.js";

// Session cookie ("token=...") kept in memory for the lifetime of the MCP process.
let sessionCookie: string | null = null;

const login = async (): Promise<string> => {
  const response = await fetch(`${config.DIET_API_URL}/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: config.DIET_EMAIL, password: config.DIET_PASSWORD }),
  });

  if (!response.ok) {
    throw new Error(`Login failed with status ${response.status}`);
  }

  const tokenCookie = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("token="));

  if (!tokenCookie) {
    throw new Error("Login succeeded but no token cookie was returned");
  }

  // Keep only "token=value", drop attributes like HttpOnly, Path, Max-Age.
  return tokenCookie.split(";")[0];
};

const getSessionCookie = async (): Promise<string> => {
  if (!sessionCookie) {
    sessionCookie = await login();
  }
  return sessionCookie;
};

const fetchWithSession = async (path: string): Promise<Response> =>
  fetch(`${config.DIET_API_URL}${path}`, {
    headers: { Cookie: await getSessionCookie() },
  });

// GET with lazy login; on 401 (expired token) log in again once and retry.
export const apiGet = async (path: string): Promise<Response> => {
  const response = await fetchWithSession(path);
  if (response.status !== 401) return response;

  sessionCookie = null;
  return fetchWithSession(path);
};
