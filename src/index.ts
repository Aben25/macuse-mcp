#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";
import { registerAllTools } from "./tools/index.js";
import { log } from "./utils/logger.js";

async function main() {
  const server = createServer();

  registerAllTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  log("Server started on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
