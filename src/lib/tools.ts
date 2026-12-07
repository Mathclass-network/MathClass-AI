/** Shared shapes for the assistant's tools (memory, web research, questions). */

export type ToolResult = {
  ok: boolean;
  text: string;
  isError: boolean;
};

/** Rough byte size of a tool result, for the trace badge. */
export function formatBytes(text: string): string {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A readable fallback label for a tool with no hand-written one. */
export function describeTool(name: string): { label: string; detail: string } {
  return { label: name.replace(/_/g, " "), detail: "" };
}
