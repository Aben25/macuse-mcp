import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa } from "../utils/jxa.js";
import { runShellCommand } from "../utils/shell.js";

export function registerSystemTools(server: McpServer) {
  // get_volume
  server.tool(
    "get_volume",
    "Get the current system volume level (0-100) and mute status.",
    {},
    async () => {
      const vol = await runJxa<unknown>(`
        const app = Application.currentApplication();
        app.includeStandardAdditions = true;
        const vol = app.getVolumeSettings();
        return JSON.stringify({
          outputVolume: vol.outputVolume(),
          inputVolume: vol.inputVolume(),
          outputMuted: vol.outputMuted(),
        });
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(vol, null, 2) }],
      };
    }
  );

  // set_volume
  server.tool(
    "set_volume",
    "Set the system volume level (0-100) or toggle mute.",
    {
      volume: z.coerce.number().min(0).max(100).optional().describe("Volume level 0-100"),
      muted: z.boolean().optional().describe("Mute/unmute output"),
    },
    async (args) => {
      const parts: string[] = [];
      if (args.volume !== undefined) {
        parts.push(`app.setVolume(${args.volume / 100 * 7})`); // macOS volume is 0-7
      }
      if (args.muted !== undefined) {
        parts.push(`app.setVolume(null, { outputMuted: ${args.muted} })`);
      }

      // Use osascript set volume which takes 0-7
      if (args.volume !== undefined) {
        await runJxa(`
          const app = Application.currentApplication();
          app.includeStandardAdditions = true;
          const vol = ${Math.round(args.volume / 100 * 7)};
          app.setVolume(vol);
          return JSON.stringify({ volume: ${args.volume} });
        `);
      }
      if (args.muted !== undefined) {
        await runJxa(`
          const app = Application.currentApplication();
          app.includeStandardAdditions = true;
          app.setVolume(null, { outputMuted: ${args.muted} });
          return JSON.stringify({ muted: ${args.muted} });
        `);
      }

      return {
        content: [
          {
            type: "text" as const,
            text: `Volume ${args.volume !== undefined ? `set to ${args.volume}%` : ""}${args.muted !== undefined ? (args.muted ? " (muted)" : " (unmuted)") : ""}`,
          },
        ],
      };
    }
  );

  // system_info
  server.tool(
    "system_info",
    "Get system information: macOS version, hardware specs, memory usage, uptime, disk space.",
    {},
    async () => {
      const result = await runShellCommand(
        `echo '{"macosVersion":"'$(sw_vers -productVersion)'","buildVersion":"'$(sw_vers -buildVersion)'","chip":"'$(sysctl -n machdep.cpu.brand_string 2>/dev/null || uname -m)'","memory":"'$(sysctl -n hw.memsize | awk '{printf "%.0f GB", $1/1073741824}')'","uptime":"'$(uptime | sed 's/.*up //' | sed 's/,.*//')'","hostname":"'$(hostname)'","user":"'$(whoami)'"}'`
      );

      return {
        content: [{ type: "text" as const, text: result.stdout.trim() }],
      };
    }
  );

  // toggle_dark_mode
  server.tool(
    "toggle_dark_mode",
    "Toggle macOS dark mode on or off, or set it explicitly.",
    {
      enabled: z.boolean().optional().describe("Set dark mode: true=dark, false=light. Omit to toggle."),
    },
    async (args) => {
      const script = args.enabled !== undefined
        ? `
          const se = Application("System Events");
          se.appearancePreferences.darkMode.set(${args.enabled});
          return JSON.stringify({ darkMode: ${args.enabled} });
        `
        : `
          const se = Application("System Events");
          const current = se.appearancePreferences.darkMode();
          se.appearancePreferences.darkMode.set(!current);
          return JSON.stringify({ darkMode: !current });
        `;

      const result = await runJxa<unknown>(script);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
      };
    }
  );

  // send_notification
  server.tool(
    "send_notification",
    "Display a macOS notification with title and message.",
    {
      title: z.string().describe("Notification title"),
      message: z.string().describe("Notification message body"),
      subtitle: z.string().optional().describe("Notification subtitle"),
      sound: z.string().optional().describe("Sound name (e.g., 'Basso', 'Ping', 'Pop')"),
    },
    async (args) => {
      const subtitle = args.subtitle ? `, subtitle: "${args.subtitle.replace(/"/g, '\\"')}"` : "";
      const sound = args.sound ? `, soundName: "${args.sound.replace(/"/g, '\\"')}"` : "";

      await runJxa(`
        const app = Application.currentApplication();
        app.includeStandardAdditions = true;
        app.displayNotification("${args.message.replace(/"/g, '\\"')}", {
          withTitle: "${args.title.replace(/"/g, '\\"')}"${subtitle}${sound}
        });
        return JSON.stringify({ sent: true });
      `);

      return {
        content: [{ type: "text" as const, text: `Notification sent: "${args.title}"` }],
      };
    }
  );
}
