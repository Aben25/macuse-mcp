import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";

export function registerWindowTools(server: McpServer) {
  // focus_window
  server.tool(
    "focus_window",
    "Bring a window to the front by app name and optional window title.",
    {
      app: z.string().describe("Application name"),
      title: z.string().optional().describe("Window title (partial match). If omitted, focuses first window."),
    },
    async (args) => {
      const titleFilter = args.title
        ? `const wins = proc.windows.whose({ name: { _contains: "${args.title.replace(/"/g, '\\"')}" } })();
           if (wins.length > 0) { wins[0].actions["AXRaise"].perform(); }`
        : `const wins = proc.windows();
           if (wins.length > 0) { wins[0].actions["AXRaise"].perform(); }`;

      await runJxa(`
        const se = Application("System Events");
        const app = Application("${args.app.replace(/"/g, '\\"')}");
        app.activate();
        delay(0.3);
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        ${titleFilter}
        return JSON.stringify({ focused: true, app: "${args.app.replace(/"/g, '\\"')}" });
      `);

      return {
        content: [{ type: "text" as const, text: `Focused window: ${args.app}${args.title ? ` — "${args.title}"` : ""}` }],
      };
    }
  );

  // resize_window
  server.tool(
    "resize_window",
    "Resize a window to specific dimensions.",
    {
      app: z.string().describe("Application name"),
      width: z.coerce.number().describe("New width in pixels"),
      height: z.coerce.number().describe("New height in pixels"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      await runJxa(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];
        win.size.set([${args.width}, ${args.height}]);
        return JSON.stringify({ resized: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Resized ${args.app} window to ${args.width}x${args.height}` }],
      };
    }
  );

  // move_window
  server.tool(
    "move_window",
    "Move a window to specific screen coordinates.",
    {
      app: z.string().describe("Application name"),
      x: z.coerce.number().describe("New X position"),
      y: z.coerce.number().describe("New Y position"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      await runJxa(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];
        win.position.set([${args.x}, ${args.y}]);
        return JSON.stringify({ moved: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Moved ${args.app} window to (${args.x}, ${args.y})` }],
      };
    }
  );

  // minimize_window
  server.tool(
    "minimize_window",
    "Minimize a window to the dock.",
    {
      app: z.string().describe("Application name"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      await runJxa(`
        const app = Application("${args.app.replace(/"/g, '\\"')}");
        app.windows[${idx}].miniaturized.set(true);
        return JSON.stringify({ minimized: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Minimized ${args.app} window` }],
      };
    }
  );

  // maximize_window
  server.tool(
    "maximize_window",
    "Maximize (zoom) a window to fill the screen.",
    {
      app: z.string().describe("Application name"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      await runJxa(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];
        // Get screen bounds
        ObjC.import('AppKit');
        const screen = $.NSScreen.mainScreen;
        const vf = screen.visibleFrame;
        win.position.set([vf.origin.x, vf.origin.y]);
        win.size.set([vf.size.width, vf.size.height]);
        return JSON.stringify({ maximized: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Maximized ${args.app} window` }],
      };
    }
  );

  // close_window
  server.tool(
    "close_window",
    "Close a window.",
    {
      app: z.string().describe("Application name"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      await runJxa(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];
        // Try clicking the close button
        try {
          win.buttons.whose({ subrole: "AXCloseButton" })[0].click();
        } catch(e) {
          // Fallback: use Cmd+W
          const app = Application("${args.app.replace(/"/g, '\\"')}");
          app.activate();
          delay(0.2);
          se.keystroke("w", { using: "command down" });
        }
        return JSON.stringify({ closed: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Closed ${args.app} window` }],
      };
    }
  );
}
