import { z } from "zod";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

// The token travels in a header: over plain http anyone on the network path could read it.
const isSafeToSendTokenTo = (url: string) => {
  const { protocol, hostname } = new URL(url);
  return protocol === "https:" || (protocol === "http:" && LOCAL_HOSTNAMES.has(hostname));
};

// Fail fast at startup if the MCP client did not pass the required env vars.
const envSchema = z.object({
  DIET_API_URL: z
    .url()
    .default("http://localhost:4000/api/v1")
    .refine(isSafeToSendTokenTo, "DIET_API_URL must use https:// (http:// is allowed only for localhost)"),
  // Read-only personal access token created in the diet tracker (POST /api-tokens).
  DIET_API_TOKEN: z.string().startsWith("dt_", "DIET_API_TOKEN must be a diet tracker api token (dt_...)"),
});

export const config = envSchema.parse(process.env);
