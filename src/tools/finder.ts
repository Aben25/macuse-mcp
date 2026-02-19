import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";
import { runCommand } from "../utils/shell.js";
import { stat } from "node:fs/promises";

export function registerFinderTools(server: McpServer) {
  // open_file
  server.tool(
    "open_file",
    "Open a file or URL with the default application, or specify which app to use.",
    {
      path: z.string().describe("File path or URL to open"),
      app: z.string().optional().describe("Application to open with (e.g., 'Visual Studio Code')"),
    },
    async (args) => {
      const openArgs = [args.path];
      if (args.app) {
        openArgs.unshift("-a", args.app);
      }
      await runCommand("open", openArgs);

      return {
        content: [
          {
            type: "text" as const,
            text: `Opened ${args.path}${args.app ? ` with ${args.app}` : ""}`,
          },
        ],
      };
    }
  );

  // reveal_in_finder
  server.tool(
    "reveal_in_finder",
    "Reveal a file or folder in Finder (select it in its parent directory).",
    {
      path: z.string().describe("File or folder path to reveal"),
    },
    async (args) => {
      await runCommand("open", ["-R", args.path]);

      return {
        content: [{ type: "text" as const, text: `Revealed ${args.path} in Finder` }],
      };
    }
  );

  // get_file_info
  server.tool(
    "get_file_info",
    "Get metadata about a file: size, dates, type, permissions.",
    {
      path: z.string().describe("File path"),
    },
    async (args) => {
      const stats = await stat(args.path);

      const info = {
        path: args.path,
        size: stats.size,
        sizeHuman: formatSize(stats.size),
        isDirectory: stats.isDirectory(),
        isFile: stats.isFile(),
        isSymlink: stats.isSymbolicLink(),
        created: stats.birthtime.toISOString(),
        modified: stats.mtime.toISOString(),
        accessed: stats.atime.toISOString(),
        permissions: stats.mode.toString(8),
      };

      return {
        content: [{ type: "text" as const, text: JSON.stringify(info, null, 2) }],
      };
    }
  );

  // trash_file
  server.tool(
    "trash_file",
    "Move a file or folder to the Trash.",
    {
      path: z.string().describe("File or folder path to trash"),
    },
    async (args) => {
      const escapedPath = args.path.replace(/"/g, '\\"');
      await runJxa(`
        const finder = Application("Finder");
        const posixFile = Path("${escapedPath}");
        finder.delete(posixFile);
        return JSON.stringify({ trashed: true, path: "${escapedPath}" });
      `);

      return {
        content: [{ type: "text" as const, text: `Moved to Trash: ${args.path}` }],
      };
    }
  );
}

function formatSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
