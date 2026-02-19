import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";

// Map of common key names to macOS key codes
const KEY_CODES: Record<string, number> = {
  return: 36, enter: 36, tab: 48, space: 49, delete: 51, backspace: 51,
  escape: 53, esc: 53, command: 55, shift: 56, capslock: 57,
  option: 58, alt: 58, control: 59, ctrl: 59,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97,
  f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111,
  home: 115, end: 119, pageup: 116, pagedown: 121,
  left: 123, right: 124, down: 125, up: 126,
  forwarddelete: 117,
  volumeup: 72, volumedown: 73, mute: 74,
};

export function registerKeyboardTools(server: McpServer) {
  // type_text
  server.tool(
    "type_text",
    "Type a string of text at the current cursor position. Simulates typing each character.",
    {
      text: z.string().describe("Text to type"),
      delay: z.coerce.number().optional().describe("Delay between keystrokes in seconds (default: 0)"),
    },
    async (args) => {
      // Escape the text for JXA string literal
      const escaped = args.text
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\t/g, "\\t");

      await runJxa(`
        const se = Application("System Events");
        const text = "${escaped}";
        const delayTime = ${args.delay ?? 0};
        if (delayTime > 0) {
          for (const char of text) {
            se.keystroke(char);
            delay(delayTime);
          }
        } else {
          se.keystroke(text);
        }
        return JSON.stringify({ typed: true, length: text.length });
      `);

      return {
        content: [
          {
            type: "text" as const,
            text: `Typed ${args.text.length} characters`,
          },
        ],
      };
    }
  );

  // key_combo
  server.tool(
    "key_combo",
    "Press a keyboard shortcut combination (e.g., 'command+c', 'command+shift+s'). Use '+' to separate keys.",
    {
      combo: z.string().describe("Key combination like 'command+c', 'command+shift+s', 'control+option+delete'"),
    },
    async (args) => {
      const parts = args.combo.toLowerCase().split("+").map((s) => s.trim());
      const modifiers: string[] = [];
      let mainKey = "";

      for (const part of parts) {
        if (["command", "cmd", "shift", "option", "alt", "control", "ctrl", "fn"].includes(part)) {
          const normalized = part === "cmd" ? "command" : part === "alt" ? "option" : part === "ctrl" ? "control" : part;
          modifiers.push(normalized);
        } else {
          mainKey = part;
        }
      }

      const modifierStr = modifiers.length
        ? `using [${modifiers.map((m) => `"${m} down"`).join(", ")}]`
        : "";

      const keyCode = KEY_CODES[mainKey];
      if (keyCode !== undefined) {
        await runJxa(`
          const se = Application("System Events");
          se.keyCode(${keyCode}, { ${modifierStr ? `using: [${modifiers.map((m) => `"${m} down"`).join(", ")}]` : ""} });
          return JSON.stringify({ combo: "${args.combo}", pressed: true });
        `);
      } else {
        // Use keystroke for single character keys
        await runJxa(`
          const se = Application("System Events");
          se.keystroke("${mainKey}", { ${modifierStr ? `using: [${modifiers.map((m) => `"${m} down"`).join(", ")}]` : ""} });
          return JSON.stringify({ combo: "${args.combo}", pressed: true });
        `);
      }

      return {
        content: [
          { type: "text" as const, text: `Pressed ${args.combo}` },
        ],
      };
    }
  );

  // key_press
  server.tool(
    "key_press",
    "Press a single key with optional modifiers. Useful for special keys (return, escape, tab, arrow keys, F-keys).",
    {
      key: z.string().describe("Key name: return, escape, tab, space, delete, up, down, left, right, f1-f12, or a single character"),
      modifiers: z
        .array(z.enum(["command", "shift", "option", "control"]))
        .optional()
        .describe("Modifier keys to hold"),
    },
    async (args) => {
      const keyCode = KEY_CODES[args.key.toLowerCase()];
      const mods = args.modifiers ?? [];
      const modStr = mods.length
        ? `using: [${mods.map((m) => `"${m} down"`).join(", ")}]`
        : "";

      if (keyCode !== undefined) {
        await runJxa(`
          const se = Application("System Events");
          se.keyCode(${keyCode}${modStr ? `, { ${modStr} }` : ""});
          return JSON.stringify({ key: "${args.key}", pressed: true });
        `);
      } else {
        await runJxa(`
          const se = Application("System Events");
          se.keystroke("${args.key}"${modStr ? `, { ${modStr} }` : ""});
          return JSON.stringify({ key: "${args.key}", pressed: true });
        `);
      }

      return {
        content: [
          { type: "text" as const, text: `Pressed ${args.key}${mods.length ? ` with ${mods.join("+")}` : ""}` },
        ],
      };
    }
  );
}
