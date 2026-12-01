import { config } from "./config.js";

// Every request carries the read-only api token — no login, no session, no password.
export const apiGet = async (path: string): Promise<Response> =>
  fetch(`${config.DIET_API_URL}${path}`, {
    headers: { Authorization: `Bearer ${config.DIET_API_TOKEN}` },
  });
