/**
 * The entry that links an AI app to the editor. It is one entry, "kongrade-editor", in the app's own settings. It says
 * how to start the editor's MCP server.
 */

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { isJsonList, isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../../core/formats/json.ts";
import { requireJsonObject } from "../../../core/formats/readJson.ts";
import type { AiAppLinkState } from "../../viewer/aiLink/aiAppTypes.ts";

/** The name of the entry in the settings of the AI app. */
export const SERVER_NAME = "kongrade-editor";

/** The editor's own Electron, run as Node, starts the server. The user has no Node.js to install. */
export type ServerStart = {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: { readonly ELECTRON_RUN_AS_NODE: "1" };
};

export function serverStart(electron: string, projectRoot: string): ServerStart {
  return { command: electron, args: [join(projectRoot, "build", "editor", "ai", "mcpServer.js")], env: { ELECTRON_RUN_AS_NODE: "1" } };
}

/** The settings of an AI app. Null when the file is missing. It throws when the file does not hold an object. */
export function readAppSettings(file: string): JsonObject | null {
  return existsSync(file) ? requireJsonObject(parseJson(readFileSync(file, "utf-8")), file, "a JSON object") : null;
}

/** The editor's entry in the settings of an AI app. Undefined when the app is not linked. */
export function entryIn(settings: JsonObject | null): JsonValue | undefined {
  const servers = settings?.["mcpServers"];
  return isJsonObject(servers) ? servers[SERVER_NAME] : undefined;
}

/** How an app that is on this computer is linked to the editor. Settings that cannot be read hold no link. */
export function linkStateIn(settingsFile: string, start: ServerStart): AiAppLinkState {
  try {
    const entry = entryIn(readAppSettings(settingsFile));
    if (entry === undefined) {
      return "found";
    }
    return startsThisCopy(entry, start) ? "linked" : "elsewhere";
  } catch {
    return "found";
  }
}

/** Whether an entry starts this copy of the editor. Two ways to write the same path are the same. */
function startsThisCopy(entry: JsonValue, start: ServerStart): boolean {
  const { command, args } = isJsonObject(entry) ? entry : {};
  const written = [command, ...(isJsonList(args) ? args : [])];
  const expected = [start.command, ...start.args];
  return written.length === expected.length && written.every((word, index) => typeof word === "string" && isSameFile(word, expected[index] ?? ""));
}

function isSameFile(first: string, second: string): boolean {
  const [one, other] = [resolve(first), resolve(second)];
  return process.platform === "win32" ? one.toLowerCase() === other.toLowerCase() : one === other;
}
