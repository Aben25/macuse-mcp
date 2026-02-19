import { execFile } from "node:child_process";
import { access, constants } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { logError, log } from "./logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const HELPER_PATH = resolve(__dirname, "../../bin/macuse-helper");
const TIMEOUT_MS = 15_000;

let helperAvailable: boolean | null = null;

/**
 * Check if the Swift helper binary exists and is executable.
 */
export async function isHelperAvailable(): Promise<boolean> {
  if (helperAvailable !== null) return helperAvailable;
  try {
    await access(HELPER_PATH, constants.X_OK);
    helperAvailable = true;
  } catch {
    helperAvailable = false;
    log("Swift helper not found at", HELPER_PATH, "— mouse/AX features will use fallbacks");
  }
  return helperAvailable;
}

/**
 * Run the Swift helper with a subcommand and JSON arguments.
 * Returns parsed JSON output.
 */
export async function runHelper<T = unknown>(
  subcommand: string,
  args: Record<string, unknown> = {}
): Promise<T> {
  if (!(await isHelperAvailable())) {
    throw new Error(
      "Swift helper binary not available. Build it with: npm run build-swift"
    );
  }

  const jsonArgs = JSON.stringify(args);

  return new Promise<T>((resolve, reject) => {
    execFile(
      HELPER_PATH,
      [subcommand, jsonArgs],
      { timeout: TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          logError("swift-helper", error);
          reject(
            new Error(`Swift helper "${subcommand}" failed: ${error.message}\n${stderr}`)
          );
          return;
        }
        const output = stdout.trim();
        if (!output) {
          resolve(undefined as T);
          return;
        }
        try {
          resolve(JSON.parse(output) as T);
        } catch {
          resolve(output as T);
        }
      }
    );
  });
}
