import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";
import { runCommand } from "../utils/shell.js";

export function registerAppTools(server: McpServer) {
  // open_app
  server.tool(
    "open_app",
    "Launch an application by name. If already running, brings it to the foreground.",
    {
      name: z.string().describe("Application name (e.g., 'Safari', 'Visual Studio Code', 'Finder')"),
    },
    async (args) => {
      await runJxa(`
        const app = Application("${args.name.replace(/"/g, '\\"')}");
        app.activate();
        return JSON.stringify({ opened: true, app: "${args.name.replace(/"/g, '\\"')}" });
      `);

      return {
        content: [{ type: "text" as const, text: `Opened ${args.name}` }],
      };
    }
  );

  // quit_app
  server.tool(
    "quit_app",
    "Quit an application gracefully, or force-quit it.",
    {
      name: z.string().describe("Application name"),
      force: z.boolean().optional().describe("Force quit (default: false)"),
    },
    async (args) => {
      if (args.force) {
        await runCommand("killall", [args.name]).catch(() => {});
      } else {
        await runJxa(`
          const app = Application("${args.name.replace(/"/g, '\\"')}");
          app.quit();
          return JSON.stringify({ quit: true });
        `);
      }

      return {
        content: [{ type: "text" as const, text: `${args.force ? "Force-quit" : "Quit"} ${args.name}` }],
      };
    }
  );

  // list_apps
  server.tool(
    "list_apps",
    "List all currently running applications with PIDs and window counts.",
    {},
    async () => {
      const apps = await runJxa<unknown>(`
        const se = Application("System Events");
        const procs = se.applicationProcesses();
        const result = [];
        for (const proc of procs) {
          try {
            result.push({
              name: proc.name(),
              pid: proc.unixId(),
              bundleId: proc.bundleIdentifier() || null,
              visible: proc.visible(),
              frontmost: proc.frontmost(),
              windowCount: proc.windows().length,
            });
          } catch(e) {}
        }
        result.sort((a, b) => a.name.localeCompare(b.name));
        return JSON.stringify(result);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(apps, null, 2) }],
      };
    }
  );

  // activate_app
  server.tool(
    "activate_app",
    "Bring an application to the foreground (activate it).",
    {
      name: z.string().describe("Application name"),
    },
    async (args) => {
      await runJxa(`
        const app = Application("${args.name.replace(/"/g, '\\"')}");
        app.activate();
        return JSON.stringify({ activated: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Activated ${args.name}` }],
      };
    }
  );

  // app_info
  server.tool(
    "app_info",
    "Get detailed information about an application: bundle ID, version, path, window list.",
    {
      name: z.string().describe("Application name"),
    },
    async (args) => {
      const info = await runJxa<unknown>(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.name.replace(/"/g, '\\"')}");
        const bundleId = proc.bundleIdentifier() || "";
        const pid = proc.unixId();

        // Get app path from bundle ID
        ObjC.import('AppKit');
        let appPath = "";
        let version = "";
        if (bundleId) {
          const ws = $.NSWorkspace.sharedWorkspace;
          const url = ws.URLForApplicationWithBundleIdentifier(bundleId);
          if (url) {
            appPath = url.path.js;
          }
          // Get version from Info.plist
          const bundle = $.NSBundle.bundleWithIdentifier(bundleId);
          if (bundle) {
            const v = bundle.objectForInfoDictionaryKey("CFBundleShortVersionString");
            version = v ? v.js : "";
          }
        }

        const wins = [];
        try {
          const windows = proc.windows();
          for (const w of windows) {
            try {
              wins.push({
                title: w.name() || "",
                position: w.position(),
                size: w.size(),
              });
            } catch(e) {}
          }
        } catch(e) {}

        return JSON.stringify({
          name: "${args.name.replace(/"/g, '\\"')}",
          bundleId,
          pid,
          path: appPath,
          version,
          frontmost: proc.frontmost(),
          visible: proc.visible(),
          windows: wins,
        });
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(info, null, 2) }],
      };
    }
  );
}
