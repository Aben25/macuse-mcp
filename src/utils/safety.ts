import { logError } from "./logger.js";

// Commands that are blocked from run_shell
const BLOCKED_COMMANDS = new Set([
  "rm -rf /",
  "rm -rf /*",
  "mkfs",
  "dd if=/dev/zero",
  "dd if=/dev/random",
  ":(){ :|:& };:",
  "chmod -R 777 /",
  "diskutil eraseDisk",
  "diskutil eraseVolume",
]);

// Patterns that are blocked
const BLOCKED_PATTERNS = [
  /\brm\s+(-[a-zA-Z]*f[a-zA-Z]*\s+)?\/\s*$/,  // rm -rf /
  /\bmkfs\b/,
  /\bdd\s+if=\/dev\/(zero|random|urandom)\b/,
  />\s*\/dev\/sda/,
  /\bchmod\s+(-R\s+)?777\s+\/\s*$/,
  /\bdiskutil\s+(erase|partition)/i,
];

/**
 * Check if a shell command is safe to execute.
 * Returns null if safe, or an error message if blocked.
 */
export function checkCommandSafety(command: string): string | null {
  const trimmed = command.trim();

  // Check exact matches
  if (BLOCKED_COMMANDS.has(trimmed)) {
    return `Command blocked for safety: "${trimmed}"`;
  }

  // Check patterns
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(trimmed)) {
      return `Command blocked — matches dangerous pattern: ${pattern.source}`;
    }
  }

  return null;
}

// Simple rate limiter
const rateLimitState = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60; // 60 calls per minute per tool

export function checkRateLimit(toolName: string): boolean {
  const now = Date.now();
  const calls = rateLimitState.get(toolName) ?? [];

  // Remove old entries
  const recent = calls.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX) {
    logError("rate-limit", `Tool "${toolName}" rate limited (${RATE_LIMIT_MAX}/min)`);
    return false;
  }

  recent.push(now);
  rateLimitState.set(toolName, recent);
  return true;
}
