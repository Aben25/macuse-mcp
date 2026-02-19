import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runCommand, runShellCommand } from "../utils/shell.js";

export function registerShortcutTools(server: McpServer) {
  // list_shortcuts
  server.tool(
    "list_shortcuts",
    "List all available Apple Shortcuts on this Mac.",
    {},
    async () => {
      const result = await runCommand("shortcuts", ["list"]);
      const shortcuts = result.stdout
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((name) => ({ name: name.trim() }));

      return {
        content: [{ type: "text" as const, text: JSON.stringify(shortcuts, null, 2) }],
      };
    }
  );

  // run_shortcut
  server.tool(
    "run_shortcut",
    "Run an Apple Shortcut by name. Optionally pass input text.",
    {
      name: z.string().describe("Shortcut name (from list_shortcuts)"),
      input: z.string().optional().describe("Input text to pass to the shortcut"),
    },
    async (args) => {
      const shortcutArgs = ["run", args.name];

      if (args.input) {
        // Pipe input via stdin
        const result = await runShellCommand(
          `echo ${JSON.stringify(args.input)} | shortcuts run ${JSON.stringify(args.name)}`,
          { timeout: 60_000 }
        );
        return {
          content: [
            {
              type: "text" as const,
              text: result.stdout
                ? `Output:\n${result.stdout}`
                : `Shortcut "${args.name}" executed${result.stderr ? `\nstderr: ${result.stderr}` : ""}`,
            },
          ],
        };
      }

      const result = await runCommand("shortcuts", shortcutArgs, { timeout: 60_000 });

      return {
        content: [
          {
            type: "text" as const,
            text: result.stdout
              ? `Output:\n${result.stdout}`
              : `Shortcut "${args.name}" executed${result.stderr ? `\nstderr: ${result.stderr}` : ""}`,
          },
        ],
      };
    }
  );
}
