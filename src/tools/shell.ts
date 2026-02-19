import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runShellCommand } from "../utils/shell.js";
import { checkCommandSafety } from "../utils/safety.js";

export function registerShellTools(server: McpServer) {
  // run_shell
  server.tool(
    "run_shell",
    "Execute a shell command and return its output. Includes safety checks to block dangerous commands. Use with caution.",
    {
      command: z.string().describe("Shell command to execute"),
      cwd: z.string().optional().describe("Working directory (default: user home)"),
      timeout: z.coerce.number().optional().describe("Timeout in milliseconds (default: 30000, max: 120000)"),
    },
    async (args) => {
      // Safety check
      const blocked = checkCommandSafety(args.command);
      if (blocked) {
        return {
          content: [{ type: "text" as const, text: blocked }],
          isError: true,
        };
      }

      const timeout = Math.min(args.timeout ?? 30_000, 120_000);

      try {
        const result = await runShellCommand(args.command, {
          cwd: args.cwd,
          timeout,
        });

        const output = [
          result.stdout ? `stdout:\n${result.stdout}` : "",
          result.stderr ? `stderr:\n${result.stderr}` : "",
          `exit code: ${result.exitCode}`,
        ]
          .filter(Boolean)
          .join("\n\n");

        return {
          content: [{ type: "text" as const, text: output }],
          isError: result.exitCode !== 0,
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Command failed: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
