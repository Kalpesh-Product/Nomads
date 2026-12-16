import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createVisaRuleMcpServer } from "./visaRuleMcpTools.js";

// Load environment variables from backend/.env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });

// ---------------------------------------------------------------------------
// DATABASE CONNECTION (CRITICAL: Logs must go to stderr, not stdout!)
// ---------------------------------------------------------------------------
async function initDatabase() {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) {
    console.error("[Nomads MCP Error] MONGO_URL is missing in backend/.env");
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUrl);
    console.error("[Nomads MCP] Successfully connected to MongoDB.");
  } catch (err) {
    console.error("[Nomads MCP DB Error]", err.message);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// LOCAL STDIO ENTRY POINT
// Spawned directly by Claude via .mcp.json for local use. The remote/shared
// path for colleagues is the /mcp route mounted in server.js (mcp/mcpRouter.js),
// deployed on wono.co — not this file.
// ---------------------------------------------------------------------------
async function main() {
  await initDatabase();

  const server = createVisaRuleMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[Nomads MCP] Visa Rule MCP Server is listening on stdio.");
}

main().catch((err) => {
  console.error("[Nomads MCP Fatal]", err);
  process.exit(1);
});
