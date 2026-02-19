import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerScreenTools } from "./screen.js";
import { registerMouseTools } from "./mouse.js";
import { registerKeyboardTools } from "./keyboard.js";
import { registerWindowTools } from "./window.js";
import { registerAppTools } from "./app.js";
import { registerUITools } from "./ui.js";
import { registerClipboardTools } from "./clipboard.js";
import { registerSystemTools } from "./system.js";
import { registerFinderTools } from "./finder.js";
import { registerAppleAppTools } from "./apple-apps.js";
import { registerShellTools } from "./shell.js";
import { registerShortcutTools } from "./shortcuts.js";

export function registerAllTools(server: McpServer): void {
  registerScreenTools(server);      // 3 tools
  registerMouseTools(server);       // 5 tools
  registerKeyboardTools(server);    // 3 tools
  registerWindowTools(server);      // 6 tools
  registerAppTools(server);         // 5 tools
  registerUITools(server);          // 4 tools
  registerClipboardTools(server);   // 2 tools
  registerSystemTools(server);      // 5 tools
  registerFinderTools(server);      // 4 tools
  registerAppleAppTools(server);    // 5 tools
  registerShellTools(server);       // 1 tool
  registerShortcutTools(server);    // 2 tools
  // Total: 45 tools
}
