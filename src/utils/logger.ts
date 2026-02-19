const PREFIX = "[macuse-mcp]";

export function log(...args: unknown[]): void {
  console.error(PREFIX, ...args);
}

export function logError(context: string, error: unknown): void {
  const msg = error instanceof Error ? error.message : String(error);
  console.error(PREFIX, `ERROR (${context}):`, msg);
}
