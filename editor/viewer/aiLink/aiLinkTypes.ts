/**
 * The messages between the server of the AI (editor/ai/mcpServer.ts) and the open window of the editor.
 *
 * The server sends each tool that the AI calls to the main program of the editor (editor/main/aiLink.ts). The main
 * program gives it to the page, which runs it and answers. Each message is one line of JSON.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";

/** A tool that the AI calls. */
export interface AiLinkCommand {
  readonly id: number;
  readonly tool: string;
  readonly input: JsonObject;
}

/** What the tool gives, or why it is refused. */
export type AiLinkAnswer =
  | { readonly id: number; readonly ok: true; readonly result: JsonValue | undefined }
  | { readonly id: number; readonly ok: false; readonly error: string };
