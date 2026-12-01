import { z } from "zod";

// Fail fast at startup if the MCP client did not pass the required env vars.
const envSchema = z.object({
  DIET_API_URL: z.url().default("http://localhost:4000/api/v1"),
  // Read-only personal access token created in the diet tracker (POST /api-tokens).
  DIET_API_TOKEN: z.string().startsWith("dt_", "DIET_API_TOKEN must be a diet tracker api token (dt_...)"),
});

export const config = envSchema.parse(process.env);
