import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";

export function registerClipboardTools(server: McpServer) {
  // clipboard_read
  server.tool(
    "clipboard_read",
    "Read the current contents of the system clipboard.",
    {},
    async () => {
      const text = await runJxa<string>(`
        const app = Application.currentApplication();
        app.includeStandardAdditions = true;
        return JSON.stringify({ text: app.theClipboard() });
      `);

      return {
        content: [{ type: "text" as const, text: typeof text === "string" ? text : JSON.stringify(text, null, 2) }],
      };
    }
  );

  // clipboard_write
  server.tool(
    "clipboard_write",
    "Write text to the system clipboard.",
    {
      text: z.string().describe("Text to copy to clipboard"),
    },
    async (args) => {
      const escaped = args.text
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r");

      await runJxa(`
        const app = Application.currentApplication();
        app.includeStandardAdditions = true;
        app.setTheClipboardTo("${escaped}");
        return JSON.stringify({ written: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Written ${args.text.length} characters to clipboard` }],
      };
    }
  );
}
