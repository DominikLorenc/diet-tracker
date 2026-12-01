import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { apiGet, isTimeoutError } from "./apiClient.js";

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
const diarySummaryResponseSchema = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      itemsCount: z.number(),
      eaten: macroTotalsSchema,
      planned: macroTotalsSchema,
    }),
  ),
});

const apiErrorSchema = z.object({ message: z.string() });

const MAX_RANGE_DAYS = 92;

const getDiarySummaryTool = {
  title: "Get diary summary",
  description:
    "Returns the user's nutrition totals from their food diary for each day in a date range " +
    `(inclusive, at most ${MAX_RANGE_DAYS} days; for a single day use the same date for from and to). ` +
    "Each day has 'eaten' (items marked as eaten) and 'planned' (logged but not eaten yet) totals: " +
    "calories (kcal), protein, carbs and fat (grams). " +
    "IMPORTANT: itemsCount 0 means the user logged nothing that day (missing data), NOT that they ate zero — " +
    "exclude such days from averages and comparisons and say the data is missing. " +
    `For periods longer than ${MAX_RANGE_DAYS} days, split them into several calls. ` +
    "Does not include workout or training data.",
  inputSchema: z.object({
    from: z.iso.date({ error: "from must be YYYY-MM-DD, e.g. 2026-11-01" }),
    to: z.iso.date({ error: "to must be YYYY-MM-DD, e.g. 2026-11-30" }),
  }),
};

const errorResult = (message: string) => ({
  isError: true,
  content: [{ type: "text" as const, text: message }],
});

server.registerTool("get_diary_summary", getDiarySummaryTool, async ({ from, to }) => {
  const query = new URLSearchParams({ from, to });

  let response: Response;
  try {
    response = await apiGet(`/diary/summary?${query}`);
  } catch (error) {
    if (error instanceof Error && isTimeoutError(error)) {
      return errorResult(
        "The diet tracker server did not answer in time — it is probably waking up after being idle. Wait a moment and call the tool again.",
      );
    }
    return errorResult("Could not reach the diet tracker server. Check that it is running and DIET_API_URL is correct.");
  }

  if (response.status === 401) {
    return errorResult(
      "The diet tracker api token is invalid, expired or revoked. Ask the user to create a new token and update DIET_API_TOKEN.",
    );
  }
  if (response.status === 400) {
    // Pass the validation message through, so the model can fix its call (e.g. split a too long range).
    const apiError = apiErrorSchema.safeParse(await response.json());
    return errorResult(`Invalid request: ${apiError.success ? apiError.data.message : "bad date range"}`);
  }
  if (!response.ok) {
    return errorResult(`Diet tracker API returned status ${response.status}`);
  }

  const parsed = diarySummaryResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    return errorResult("Diet tracker API returned an unexpected response shape");
  }

  return { content: [{ type: "text", text: JSON.stringify(parsed.data.days) }] };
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
