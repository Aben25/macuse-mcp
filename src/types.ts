export interface ToolResult {
  content: Array<TextContent | ImageContent>;
  isError?: boolean;
}

export interface TextContent {
  type: "text";
  text: string;
}

export interface ImageContent {
  type: "image";
  data: string;
  mimeType: "image/png" | "image/jpeg";
}

export interface WindowInfo {
  id: number;
  title: string;
  app: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  minimized: boolean;
}

export interface AppInfo {
  name: string;
  bundleId: string;
  pid: number;
  frontmost: boolean;
  windowCount: number;
}

export interface UIElement {
  role: string;
  title: string;
  value: string | null;
  description: string;
  position: { x: number; y: number } | null;
  size: { width: number; height: number } | null;
  enabled: boolean;
  children?: UIElement[];
}

export interface ScreenInfo {
  id: number;
  width: number;
  height: number;
  scaleFactor: number;
  isMain: boolean;
  position: { x: number; y: number };
}

export type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResult>;

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: ToolHandler;
}
