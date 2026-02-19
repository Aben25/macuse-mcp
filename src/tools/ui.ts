import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";
import { runHelper, isHelperAvailable } from "../utils/swift-helper.js";

export function registerUITools(server: McpServer) {
  // get_ui_tree
  server.tool(
    "get_ui_tree",
    "Get the accessibility UI tree for an application. Returns roles, titles, values, and positions of UI elements. Use maxDepth to control tree depth.",
    {
      app: z.string().describe("Application name"),
      maxDepth: z.coerce.number().optional().describe("Maximum depth to traverse (default: 3)"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const depth = args.maxDepth ?? 3;
      const idx = args.windowIndex ?? 0;

      // Try Swift helper first for deeper/more reliable AX traversal
      if (await isHelperAvailable()) {
        try {
          const tree = await runHelper<unknown>("accessibility-tree", {
            app: args.app,
            maxDepth: depth,
            windowIndex: idx,
          });
          return {
            content: [{ type: "text" as const, text: JSON.stringify(tree, null, 2) }],
          };
        } catch {
          // Fall through to JXA
        }
      }

      const tree = await runJxa<unknown>(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];

        function getElement(el, depth) {
          if (depth <= 0) return null;
          const result = {};
          try { result.role = el.role(); } catch(e) { result.role = "unknown"; }
          try { result.title = el.title() || el.name() || ""; } catch(e) { result.title = ""; }
          try { result.value = el.value(); } catch(e) { result.value = null; }
          try { result.description = el.description(); } catch(e) { result.description = ""; }
          try {
            const pos = el.position();
            result.position = { x: pos[0], y: pos[1] };
          } catch(e) { result.position = null; }
          try {
            const sz = el.size();
            result.size = { width: sz[0], height: sz[1] };
          } catch(e) { result.size = null; }
          try { result.enabled = el.enabled(); } catch(e) { result.enabled = true; }

          if (depth > 1) {
            try {
              const children = el.uiElements();
              if (children.length > 0) {
                result.children = [];
                for (let i = 0; i < Math.min(children.length, 50); i++) {
                  const child = getElement(children[i], depth - 1);
                  if (child) result.children.push(child);
                }
              }
            } catch(e) {}
          }
          return result;
        }

        const tree = getElement(win, ${depth});
        return JSON.stringify(tree);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(tree, null, 2) }],
      };
    }
  );

  // find_ui_element
  server.tool(
    "find_ui_element",
    "Search for UI elements in an application by role, title, or description. Returns matching elements with their positions.",
    {
      app: z.string().describe("Application name"),
      role: z.string().optional().describe("UI element role (e.g., 'AXButton', 'AXTextField', 'AXStaticText')"),
      title: z.string().optional().describe("Element title or name to search for (partial match)"),
      description: z.string().optional().describe("Element description to search for (partial match)"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      const conditions: string[] = [];
      if (args.role) conditions.push(`role === "${args.role}"`);
      if (args.title) conditions.push(`(title && title.toLowerCase().includes("${args.title.toLowerCase().replace(/"/g, '\\"')}"))`);
      if (args.description) conditions.push(`(desc && desc.toLowerCase().includes("${args.description.toLowerCase().replace(/"/g, '\\"')}"))`);

      const filterExpr = conditions.length > 0 ? conditions.join(" && ") : "true";

      const elements = await runJxa<unknown>(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];
        const matches = [];

        function search(el, path) {
          if (matches.length >= 50) return;
          let role = "", title = "", desc = "";
          try { role = el.role(); } catch(e) {}
          try { title = el.title() || el.name() || ""; } catch(e) {}
          try { desc = el.description(); } catch(e) {}

          if (${filterExpr}) {
            const item = { role, title, description: desc, path };
            try {
              const pos = el.position();
              item.position = { x: pos[0], y: pos[1] };
            } catch(e) {}
            try {
              const sz = el.size();
              item.size = { width: sz[0], height: sz[1] };
            } catch(e) {}
            try { item.value = el.value(); } catch(e) {}
            try { item.enabled = el.enabled(); } catch(e) {}
            matches.push(item);
          }

          try {
            const children = el.uiElements();
            for (let i = 0; i < children.length; i++) {
              search(children[i], path + "/" + i);
            }
          } catch(e) {}
        }

        search(win, "window");
        return JSON.stringify(matches);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(elements, null, 2) }],
      };
    }
  );

  // click_ui_element
  server.tool(
    "click_ui_element",
    "Find and click a UI element by role and/or title in an application. Uses the accessibility AXPress action.",
    {
      app: z.string().describe("Application name"),
      role: z.string().optional().describe("UI element role (e.g., 'AXButton')"),
      title: z.string().describe("Element title or name to click"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      const roleFilter = args.role ? `role === "${args.role}"` : "true";

      const result = await runJxa<unknown>(`
        const se = Application("System Events");
        const app = Application("${args.app.replace(/"/g, '\\"')}");
        app.activate();
        delay(0.2);
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const win = proc.windows[${idx}];
        let clicked = false;

        function findAndClick(el) {
          if (clicked) return;
          let role = "", title = "";
          try { role = el.role(); } catch(e) {}
          try { title = el.title() || el.name() || ""; } catch(e) {}

          if (${roleFilter} && title && title.toLowerCase().includes("${args.title.toLowerCase().replace(/"/g, '\\"')}")) {
            try {
              el.actions["AXPress"].perform();
              clicked = true;
              return;
            } catch(e) {
              // Try clicking at position
              try {
                const pos = el.position();
                const sz = el.size();
                const cx = pos[0] + sz[0] / 2;
                const cy = pos[1] + sz[1] / 2;
                ObjC.import('CoreGraphics');
                const point = $.CGPointMake(cx, cy);
                const down = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseDown, point, $.kCGMouseButtonLeft);
                $.CGEventPost($.kCGHIDEventTap, down);
                delay(0.05);
                const up = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseUp, point, $.kCGMouseButtonLeft);
                $.CGEventPost($.kCGHIDEventTap, up);
                clicked = true;
                return;
              } catch(e2) {}
            }
          }

          try {
            const children = el.uiElements();
            for (const child of children) {
              findAndClick(child);
              if (clicked) return;
            }
          } catch(e) {}
        }

        findAndClick(win);
        return JSON.stringify({ clicked, title: "${args.title.replace(/"/g, '\\"')}" });
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
      };
    }
  );

  // get_element_properties
  server.tool(
    "get_element_properties",
    "Get all properties and available actions of a specific UI element at a given path.",
    {
      app: z.string().describe("Application name"),
      path: z.string().describe("Element path from get_ui_tree or find_ui_element (e.g., 'window/0/2/1')"),
      windowIndex: z.coerce.number().optional().describe("Window index (0-based, default: 0)"),
    },
    async (args) => {
      const idx = args.windowIndex ?? 0;
      const pathParts = args.path.split("/").filter(Boolean);

      // Build JXA code to navigate to the element
      let navigation = `proc.windows[${idx}]`;
      for (const part of pathParts) {
        if (part === "window") continue;
        navigation += `.uiElements[${parseInt(part)}]`;
      }

      const props = await runJxa<unknown>(`
        const se = Application("System Events");
        const proc = se.applicationProcesses.byName("${args.app.replace(/"/g, '\\"')}");
        const el = ${navigation};
        const result = {};

        try { result.role = el.role(); } catch(e) {}
        try { result.roleDescription = el.roleDescription(); } catch(e) {}
        try { result.title = el.title(); } catch(e) {}
        try { result.name = el.name(); } catch(e) {}
        try { result.value = el.value(); } catch(e) {}
        try { result.description = el.description(); } catch(e) {}
        try { result.help = el.help(); } catch(e) {}
        try { result.enabled = el.enabled(); } catch(e) {}
        try { result.focused = el.focused(); } catch(e) {}
        try { result.selected = el.selected(); } catch(e) {}
        try { result.position = el.position(); } catch(e) {}
        try { result.size = el.size(); } catch(e) {}
        try {
          result.actions = el.actions().map(a => ({
            name: a.name(),
            description: a.description(),
          }));
        } catch(e) { result.actions = []; }
        try {
          result.attributes = el.attributes().map(a => a.name());
        } catch(e) { result.attributes = []; }

        return JSON.stringify(result);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(props, null, 2) }],
      };
    }
  );
}
