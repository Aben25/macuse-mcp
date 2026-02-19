import { execFile } from "node:child_process";
import { logError } from "./logger.js";

const TIMEOUT_MS = 15_000;

/**
 * Execute a JXA (JavaScript for Automation) script via osascript.
 * The script should be a function body that returns a JSON-serializable value.
 * Returns the parsed JSON result.
 */
export async function runJxa<T = unknown>(script: string, args: string[] = []): Promise<T> {
  // Wrap in a function that calls JSON.stringify so we get clean JSON back
  const wrappedScript = `
    ObjC.import('stdlib');
    function run(argv) {
      ${script}
    }
  `;

  return new Promise<T>((resolve, reject) => {
    const child = execFile(
      "osascript",
      ["-l", "JavaScript", "-e", wrappedScript, ...args],
      { timeout: TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          logError("jxa", error);
          reject(new Error(`JXA execution failed: ${error.message}\n${stderr}`));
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
          // Not JSON — return raw string
          resolve(output as T);
        }
      }
    );
    child.stdin?.end();
  });
}

/**
 * Execute a raw JXA script that returns a string (not JSON).
 */
export async function runJxaRaw(script: string, args: string[] = []): Promise<string> {
  const wrappedScript = `
    ObjC.import('stdlib');
    function run(argv) {
      ${script}
    }
  `;

  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      "osascript",
      ["-l", "JavaScript", "-e", wrappedScript, ...args],
      { timeout: TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          logError("jxa-raw", error);
          reject(new Error(`JXA execution failed: ${error.message}\n${stderr}`));
          return;
        }
        resolve(stdout.trim());
      }
    );
    child.stdin?.end();
  });
}

/**
 * Execute an AppleScript (not JXA) via osascript.
 * Useful for apps that work better with traditional AppleScript syntax.
 */
export async function runAppleScript(script: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    execFile(
      "osascript",
      ["-e", script],
      { timeout: TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          logError("applescript", error);
          reject(new Error(`AppleScript execution failed: ${error.message}\n${stderr}`));
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}
