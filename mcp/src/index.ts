import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { apiGet } from "./apiClient.js";

// The server object: holds the "menu" (tools/resources/prompts) the AI client can see.
const server = new McpServer({
  name: "diet-tracker",
  version: "0.1.0",
});

const macroTotalsSchema = z.object({
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
});

// Don't trust the API blindly: validate the response shape before handing it to the model.
const daySummaryResponseSchema = z.object({
  date: z.string(),
  eaten: macroTotalsSchema,
  planned: macroTotalsSchema,
});

const getDaySummaryTool = {
  title: "Get day summary",
  description:
    "Returns the user's nutrition totals for a single day from their food diary, split into " +
    "'eaten' (items marked as eaten) and 'planned' (items logged but not eaten yet): " +
    "calories (kcal), protein, carbs and fat (grams). " +
    "Use it for questions about what or how much the user ate or still plans to eat on a given date. " +
    "Does not include workout or training data.",
  inputSchema: z.object({
    date: z.iso.date({ error: "Date must be YYYY-MM-DD, e.g. 2026-11-30" }),
  }),
};

const errorResult = (message: string) => ({
  isError: true,
  content: [{ type: "text" as const, text: message }],
});

server.registerTool("get_day_summary", getDaySummaryTool, async ({ date }) => {
  const response = await apiGet(`/diary/summary?date=${encodeURIComponent(date)}`);
  if (response.status === 401) {
    return errorResult(
      "The diet tracker api token is invalid, expired or revoked. Ask the user to create a new token and update DIET_API_TOKEN.",
    );
  }
  if (!response.ok) {
    return errorResult(`Diet tracker API returned status ${response.status}`);
  }

  const parsed = daySummaryResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    return errorResult("Diet tracker API returned an unexpected response shape");
  }

  return { content: [{ type: "text", text: JSON.stringify(parsed.data) }] };
});

// stdio transport: the client launches this process and talks to it over stdin/stdout.
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdout is reserved for the protocol — log to stderr only.
  console.error("diet-tracker MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
