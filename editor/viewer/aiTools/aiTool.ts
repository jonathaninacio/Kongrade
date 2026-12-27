/**
 * What a tool of the AI is: one action of the editor, that an AI app can ask for by its name.
 *
 * The tools are the same whether the editor's window is open or not. They act on an `AiHost` (aiHost.ts), which is the
 * window or a session file.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import type { ModDocument } from "../document/modDocument.ts";
import type { AiHost } from "./aiHost.ts";

export interface AiTool {
  readonly name: string;
  /** What the AI reads to know when and how to use it. */
  readonly description: string;
  /** What the tool takes, as a JSON Schema. */
  readonly inputSchema: JsonObject;
  /** Does the action and gives what the AI reads. An error it throws is a refusal, that the AI reads too. */
  readonly run: (host: AiHost, input: JsonObject) => JsonObject | Promise<JsonObject>;
}

/** Puts the sentences of a description one after the other. */
export function sentences(...parts: readonly string[]): string {
  return parts.join(" ");
}

/** The meaning of each choice, one on each line, to put between two sentences. */
export function choices(meanings: Readonly<Record<string, string>>): string {
  return Object.entries(meanings).map(([choice, meaning]) => `\n- ${choice}: ${meaning}.`).join("").concat("\n");
}

/** Said by each tool that changes only a part of an element. */
export const OTHERS_STAY = "What you do not give stays as it is.";
/** Said by each tool that has no use without the window. */
export const NEEDS_WINDOW = "It only works with the editor open.";

export const TEXT: JsonObject = { type: "string" };
export const NUMBER: JsonObject = { type: "number" };
export const WHOLE_NUMBER: JsonObject = { type: "integer" };
export const YES_OR_NO: JsonObject = { type: "boolean" };
export const OBJECT: JsonObject = { type: "object" };
/** A place, a direction or a size: [x, y, z]. */
export const POINT: JsonObject = { type: "array", items: NUMBER, minItems: 3, maxItems: 3 };

export function listOf(items: JsonObject): JsonObject {
  return { type: "array", items };
}

export function oneOf(choices: readonly string[]): JsonObject {
  return { type: "string", enum: choices };
}

export function orNull(type: "string" | "integer" | "object"): JsonObject {
  return { type: [type, "null"] };
}

export function described(value: JsonObject, description: string): JsonObject {
  return { ...value, description };
}

/** What a tool takes. Only the names in `required` must be given. */
export function inputs(properties: JsonObject = {}, required: readonly string[] = []): JsonObject {
  return { type: "object", properties, ...(required.length === 0 ? {} : { required }) };
}

/** Puts the changed mod in place, and says which element changed. */
export function changeElement({ session }: AiHost, input: JsonObject, next: ModDocument): JsonObject {
  session.change(next);
  return { changed: input["id"] };
}
