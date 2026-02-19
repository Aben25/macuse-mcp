import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runHelper, isHelperAvailable } from "../utils/swift-helper.js";
import { runJxa } from "../utils/jxa.js";

export function registerMouseTools(server: McpServer) {
  // mouse_click
  server.tool(
    "mouse_click",
    "Click the mouse at screen coordinates (x, y). Supports left/right/middle button, single/double/triple click, and modifier keys.",
    {
      x: z.coerce.number().describe("X coordinate"),
      y: z.coerce.number().describe("Y coordinate"),
      button: z.enum(["left", "right", "middle"]).optional().describe("Mouse button (default: left)"),
      clickCount: z.coerce.number().min(1).max(3).optional().describe("Number of clicks (default: 1)"),
      modifiers: z
        .array(z.enum(["command", "shift", "option", "control"]))
        .optional()
        .describe("Modifier keys to hold during click"),
    },
    async (args) => {
      if (await isHelperAvailable()) {
        await runHelper("mouse-click", {
          x: args.x,
          y: args.y,
          button: args.button ?? "left",
          clickCount: args.clickCount ?? 1,
          modifiers: args.modifiers ?? [],
        });
      } else {
        // Fallback: use AppleScript via System Events
        await runJxa(`
          ObjC.import('CoreGraphics');
          const point = $.CGPointMake(${args.x}, ${args.y});
          const moveEvent = $.CGEventCreateMouseEvent(null, $.kCGEventMouseMoved, point, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, moveEvent);
          delay(0.05);
          const downEvent = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseDown, point, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, downEvent);
          delay(0.05);
          const upEvent = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseUp, point, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, upEvent);
          return JSON.stringify({ clicked: true, x: ${args.x}, y: ${args.y} });
        `);
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Clicked at (${args.x}, ${args.y}) with ${args.button ?? "left"} button`,
          },
        ],
      };
    }
  );

  // mouse_move
  server.tool(
    "mouse_move",
    "Move the mouse cursor to screen coordinates (x, y).",
    {
      x: z.coerce.number().describe("X coordinate"),
      y: z.coerce.number().describe("Y coordinate"),
    },
    async (args) => {
      if (await isHelperAvailable()) {
        await runHelper("mouse-move", { x: args.x, y: args.y });
      } else {
        await runJxa(`
          ObjC.import('CoreGraphics');
          const point = $.CGPointMake(${args.x}, ${args.y});
          const event = $.CGEventCreateMouseEvent(null, $.kCGEventMouseMoved, point, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, event);
          return JSON.stringify({ moved: true, x: ${args.x}, y: ${args.y} });
        `);
      }
      return {
        content: [
          { type: "text" as const, text: `Mouse moved to (${args.x}, ${args.y})` },
        ],
      };
    }
  );

  // mouse_drag
  server.tool(
    "mouse_drag",
    "Drag the mouse from (startX, startY) to (endX, endY).",
    {
      startX: z.coerce.number().describe("Start X coordinate"),
      startY: z.coerce.number().describe("Start Y coordinate"),
      endX: z.coerce.number().describe("End X coordinate"),
      endY: z.coerce.number().describe("End Y coordinate"),
      button: z.enum(["left", "right"]).optional().describe("Mouse button (default: left)"),
    },
    async (args) => {
      if (await isHelperAvailable()) {
        await runHelper("mouse-drag", {
          startX: args.startX,
          startY: args.startY,
          endX: args.endX,
          endY: args.endY,
          button: args.button ?? "left",
        });
      } else {
        await runJxa(`
          ObjC.import('CoreGraphics');
          const start = $.CGPointMake(${args.startX}, ${args.startY});
          const end = $.CGPointMake(${args.endX}, ${args.endY});
          const move = $.CGEventCreateMouseEvent(null, $.kCGEventMouseMoved, start, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, move);
          delay(0.05);
          const down = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseDown, start, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, down);
          delay(0.1);
          const drag = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseDragged, end, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, drag);
          delay(0.05);
          const up = $.CGEventCreateMouseEvent(null, $.kCGEventLeftMouseUp, end, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, up);
          return JSON.stringify({ dragged: true });
        `);
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Dragged from (${args.startX}, ${args.startY}) to (${args.endX}, ${args.endY})`,
          },
        ],
      };
    }
  );

  // mouse_scroll
  server.tool(
    "mouse_scroll",
    "Scroll the mouse wheel at the current position or at specified coordinates.",
    {
      deltaX: z.coerce.number().optional().describe("Horizontal scroll amount (positive = right)"),
      deltaY: z.coerce.number().describe("Vertical scroll amount (positive = down, negative = up)"),
      x: z.coerce.number().optional().describe("X coordinate to scroll at"),
      y: z.coerce.number().optional().describe("Y coordinate to scroll at"),
    },
    async (args) => {
      if (await isHelperAvailable()) {
        await runHelper("mouse-scroll", {
          deltaX: args.deltaX ?? 0,
          deltaY: args.deltaY,
          x: args.x,
          y: args.y,
        });
      } else {
        await runJxa(`
          ObjC.import('CoreGraphics');
          ${args.x !== undefined ? `
          const point = $.CGPointMake(${args.x}, ${args.y});
          const moveEv = $.CGEventCreateMouseEvent(null, $.kCGEventMouseMoved, point, $.kCGMouseButtonLeft);
          $.CGEventPost($.kCGHIDEventTap, moveEv);
          delay(0.05);
          ` : ""}
          const scrollEvent = $.CGEventCreateScrollWheelEvent(null, 0, 2, ${-(args.deltaY ?? 0)}, ${-(args.deltaX ?? 0)});
          $.CGEventPost($.kCGHIDEventTap, scrollEvent);
          return JSON.stringify({ scrolled: true });
        `);
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `Scrolled deltaY=${args.deltaY}${args.deltaX ? `, deltaX=${args.deltaX}` : ""}`,
          },
        ],
      };
    }
  );

  // mouse_position
  server.tool(
    "mouse_position",
    "Get the current mouse cursor position.",
    {},
    async () => {
      if (await isHelperAvailable()) {
        const pos = await runHelper<{ x: number; y: number }>("mouse-position");
        return {
          content: [{ type: "text" as const, text: JSON.stringify(pos) }],
        };
      }
      const pos = await runJxa<{ x: number; y: number }>(`
        ObjC.import('CoreGraphics');
        const event = $.CGEventCreate(null);
        const point = $.CGEventGetLocation(event);
        return JSON.stringify({ x: point.x, y: point.y });
      `);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(pos) }],
      };
    }
  );
}
