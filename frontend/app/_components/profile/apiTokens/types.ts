import type { paths } from "@/src/lib/api/schema";

// Derived from the generated OpenAPI types, so it follows the backend contract automatically.
export type ApiToken =
  paths["/api-tokens"]["get"]["responses"][200]["content"]["application/json"]["apiTokens"][number];

export const API_TOKENS_QUERY_KEY = ["api-tokens"] as const;
