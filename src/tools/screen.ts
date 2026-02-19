import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { takeScreenshot } from "../utils/screenshot.js";
import { runJxa } from "../utils/jxa.js";

export function registerScreenTools(server: McpServer) {
  // screenshot
  server.tool(
    "screenshot",
    "Capture a screenshot of the full screen, a specific window, or a region. Returns base64-encoded image.",
    {
      windowId: z.coerce.number().optional().describe("Window ID to capture (from list_windows). Omit for full screen."),
      region: z
        .object({
          x: z.coerce.number(),
          y: z.coerce.number(),
          width: z.coerce.number(),
          height: z.coerce.number(),
        })
        .optional()
        .describe("Screen region to capture {x, y, width, height}"),
      format: z.enum(["png", "jpg"]).optional().describe("Image format (default: png)"),
    },
    async (args) => {
      const result = await takeScreenshot({
        windowId: args.windowId,
        region: args.region,
        format: args.format,
      });

      return {
        content: [
          {
            type: "image" as const,
            data: result.data,
            mimeType: result.mimeType,
          },
        ],
      };
    }
  );

  // screen_info
  server.tool(
    "screen_info",
    "Get display information: resolutions, scale factors, positions for all connected screens.",
    {},
    async () => {
      const info = await runJxa<unknown>(`
        const app = Application.currentApplication();
        app.includeStandardAdditions = true;
        const se = Application("System Events");
        const desktops = se.desktops();
        const screens = [];
        for (let i = 0; i < desktops.length; i++) {
          const d = desktops[i];
          screens.push({
            id: i,
            name: d.name(),
            displayName: d.displayName ? d.displayName() : d.name(),
          });
        }
        // Get resolution from screencapture or NSScreen
        ObjC.import('AppKit');
        const nsScreens = $.NSScreen.screens;
        const result = [];
        for (let i = 0; i < nsScreens.count; i++) {
          const s = nsScreens.objectAtIndex(i);
          const frame = s.frame;
          const vframe = s.visibleFrame;
          result.push({
            id: i,
            width: frame.size.width,
            height: frame.size.height,
            scaleFactor: s.backingScaleFactor,
            isMain: i === 0,
            position: { x: frame.origin.x, y: frame.origin.y },
            visibleFrame: {
              x: vframe.origin.x,
              y: vframe.origin.y,
              width: vframe.size.width,
              height: vframe.size.height,
            },
          });
        }
        return JSON.stringify(result);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(info, null, 2) }],
      };
    }
  );

  // list_windows
  server.tool(
    "list_windows",
    "List all visible windows with their IDs, titles, app names, positions, and sizes.",
    {},
    async () => {
      const windows = await runJxa<unknown>(`
        const se = Application("System Events");
        const procs = se.applicationProcesses.whose({ visible: true })();
        const result = [];
        for (const proc of procs) {
          const appName = proc.name();
          try {
            const wins = proc.windows();
            for (const win of wins) {
              try {
                const pos = win.position();
                const sz = win.size();
                result.push({
                  id: win.properties().id || null,
                  title: win.name() || "",
                  app: appName,
                  position: { x: pos[0], y: pos[1] },
                  size: { width: sz[0], height: sz[1] },
                  minimized: win.minimized ? win.minimized() : false,
                });
              } catch(e) {}
            }
          } catch(e) {}
        }
        return JSON.stringify(result);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(windows, null, 2) }],
      };
    }
  );
}
