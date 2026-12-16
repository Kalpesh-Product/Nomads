import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createVisaRuleMcpServer } from "./visaRuleMcpTools.js";

// ---------------------------------------------------------------------------
// Remote MCP endpoint, mounted at /mcp in server.js so colleagues can add it
// as a connector at https://wono.co/mcp instead of only running it locally.
// Every request gets its own Server + transport pair (stateless), as
// recommended by the MCP SDK for simple request/response tool servers.
// ---------------------------------------------------------------------------
const router = express.Router();

function requireMcpApiKey(req, res, next) {
  const expected = process.env.MCP_API_KEY;
  if (!expected) {
    console.error("[Nomads MCP Error] MCP_API_KEY is not set; refusing all /mcp requests.");
    res.status(503).json({
      jsonrpc: "2.0",
      error: { code: -32002, message: "MCP endpoint not configured." },
      id: null,
    });
    return;
  }

  const provided = req.get("x-api-key");
  if (!provided || provided !== expected) {
    res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Unauthorized: missing or invalid x-api-key header." },
      id: null,
    });
    return;
  }
  next();
}

router.post("/", requireMcpApiKey, async (req, res) => {
  try {
    const server = createVisaRuleMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless: no session tracking
    });

    res.on("close", () => {
      transport.close();
      server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("[Nomads MCP HTTP Error]", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error." },
        id: null,
      });
    }
  }
});

// Stateless mode does not support server-initiated streams or session
// termination, so GET/DELETE are not supported — matches the SDK's own
// stateless example.
router.get("/", (req, res) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  });
});

export default router;
