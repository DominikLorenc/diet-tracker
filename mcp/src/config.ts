import { z } from "zod";

// Fail fast at startup if the MCP client did not pass the required env vars.
const envSchema = z.object({
  DIET_API_URL: z.url().default("http://localhost:4000/api/v1"),
  DIET_EMAIL: z.email(),
  DIET_PASSWORD: z.string().min(1),
});

export const config = envSchema.parse(process.env);
