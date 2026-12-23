/**
 * The link between the AI's MCP server (editor/ai/mcpServer.ts) and the editor's open window:
 * the server sends each tool call to the editor's main process on a local channel
 * (editor/viewer/aiLinkPath.ts), which hands it to the window; the window runs it as its own action and answers.
 * One JSON message per line each way.
 */

/** A tool call for the window. */
export interface AiLinkCommand {
  readonly id: number;
  readonly tool: string;
  readonly input: Readonly<Record<string, unknown>>;
}

/** The window's answer: what the tool gives, or the refusal the AI reads. */
export type AiLinkAnswer =
  | { readonly id: number; readonly ok: true; readonly result: unknown }
  | { readonly id: number; readonly ok: false; readonly error: string };
