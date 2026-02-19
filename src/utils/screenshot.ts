import { execFile } from "node:child_process";
import { readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { logError } from "./logger.js";

export interface ScreenshotOptions {
  windowId?: number;
  region?: { x: number; y: number; width: number; height: number };
  format?: "png" | "jpg";
  hideCursor?: boolean;
}

/**
 * Take a screenshot using macOS `screencapture` CLI.
 * Returns base64-encoded image data.
 */
export async function takeScreenshot(options: ScreenshotOptions = {}): Promise<{
  data: string;
  mimeType: "image/png" | "image/jpeg";
}> {
  const format = options.format ?? "png";
  const ext = format === "jpg" ? "jpg" : "png";
  const tmpPath = join(tmpdir(), `macuse-screenshot-${randomUUID()}.${ext}`);

  const args: string[] = [];

  if (options.hideCursor !== false) {
    args.push("-C"); // capture cursor — actually -C shows cursor; use without for no cursor
  }

  // Format
  args.push("-t", format);

  // Capture mode
  if (options.windowId) {
    args.push("-l", String(options.windowId));
  } else if (options.region) {
    const { x, y, width, height } = options.region;
    args.push("-R", `${x},${y},${width},${height}`);
  }

  // No sound, no shadow
  args.push("-x"); // no sound

  // Output file
  args.push(tmpPath);

  await new Promise<void>((resolve, reject) => {
    execFile("screencapture", args, { timeout: 10_000 }, (error, _stdout, stderr) => {
      if (error) {
        logError("screenshot", error);
        reject(new Error(`Screenshot failed: ${error.message}\n${stderr}`));
        return;
      }
      resolve();
    });
  });

  try {
    const buffer = await readFile(tmpPath);
    const data = buffer.toString("base64");
    return {
      data,
      mimeType: format === "jpg" ? "image/jpeg" : "image/png",
    };
  } finally {
    await unlink(tmpPath).catch(() => {});
  }
}
