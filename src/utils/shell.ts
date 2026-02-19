import { execFile, exec } from "node:child_process";
import { logError } from "./logger.js";

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_BUFFER = 10 * 1024 * 1024; // 10MB

export interface ShellResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Run a shell command safely using execFile (no shell interpretation).
 */
export async function runCommand(
  command: string,
  args: string[] = [],
  options: { timeout?: number; cwd?: string; env?: Record<string, string> } = {}
): Promise<ShellResult> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;

  return new Promise<ShellResult>((resolve, reject) => {
    execFile(
      command,
      args,
      {
        timeout,
        maxBuffer: MAX_BUFFER,
        cwd: options.cwd,
        env: options.env ? { ...process.env, ...options.env } : undefined,
      },
      (error, stdout, stderr) => {
        if (error && !("code" in error)) {
          logError("shell", error);
          reject(new Error(`Command failed: ${error.message}`));
          return;
        }
        resolve({
          stdout: stdout.toString(),
          stderr: stderr.toString(),
          exitCode: (error as NodeJS.ErrnoException & { code?: number })?.code
            ? (typeof (error as any).status === "number" ? (error as any).status : 1)
            : 0,
        });
      }
    );
  });
}

/**
 * Run a shell command string through the shell (for pipes, redirects, etc.).
 * Use with caution — input should be validated first.
 */
export async function runShellCommand(
  command: string,
  options: { timeout?: number; cwd?: string } = {}
): Promise<ShellResult> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;

  return new Promise<ShellResult>((resolve, reject) => {
    exec(
      command,
      {
        timeout,
        maxBuffer: MAX_BUFFER,
        cwd: options.cwd,
        shell: "/bin/zsh",
      },
      (error, stdout, stderr) => {
        if (error && !stdout && !stderr) {
          logError("shell-cmd", error);
          reject(new Error(`Shell command failed: ${error.message}`));
          return;
        }
        resolve({
          stdout: stdout.toString(),
          stderr: stderr.toString(),
          exitCode: error ? (error as any).code ?? 1 : 0,
        });
      }
    );
  });
}
