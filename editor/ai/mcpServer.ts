/**
 * Kongrade Editor for an AI app: a server of the Model Context Protocol (MCP), on the standard input and output of its
 * process. Each line is one JSON-RPC message.
 *
 * The AI app starts it, in one of two ways:
 *   - with the program of the editor, used as Node (ELECTRON_RUN_AS_NODE=1), on build/editor/ai/mcpServer.js;
 *   - with Node, from the project: node "<project>/editor/ai/mcpServer.ts".
 *
 * Its tools act in the editor's window when it is open, and on a session file when it is not. It never goes online: the
 * AI app calls it. What it has to say to people goes on the standard error.
 */

import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readSuiteVersion } from "../../core/about/suiteVersion.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import type { AiHost } from "../viewer/aiTools/aiHost.ts";
import { AI_TOOLS, runTool, toolNamed } from "../viewer/aiTools/allTools.ts";
import { fileHost } from "./fileHost.ts";
import { INSTRUCTIONS } from "./instructions.ts";
import { answerParts } from "./mcpAnswer.ts";
import { WindowLink } from "./windowLink.ts";
import { userWorkspace } from "./workspace.ts";

/** The version of the protocol that is answered when the AI app asks for none. */
const PROTOCOL_VERSION = "2025-06-18";

/** The errors of JSON-RPC. */
const NOT_JSON = -32700;
const NOT_A_MESSAGE = -32600;
const UNKNOWN_METHOD = -32601;
const WRONG_PARAMETERS = -32602;

class McpServer {
  readonly #projectRoot: string;
  readonly #version: string;
  #link: WindowLink | null = null;
  /** Made the first time that a tool runs without the window, because reading the game takes a moment. */
  #host: AiHost | null = null;

  constructor(projectRoot: string) {
    this.#projectRoot = projectRoot;
    this.#version = readSuiteVersion(projectRoot);
  }

  async answer(message: JsonObject): Promise<void> {
    const { id, method } = message;
    const params = isJsonObject(message["params"]) ? message["params"] : {};
    // A message with no id is a notification: nothing is answered.
    if (id === undefined) {
      return;
    }
    switch (method) {
      case "initialize":
        sendResult(id, this.#introduction(params));
        break;
      case "ping":
        sendResult(id, {});
        break;
      case "tools/list":
        sendResult(id, { tools: AI_TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
        break;
      case "tools/call":
        await this.#callTool(id, params);
        break;
      default:
        sendError(id, UNKNOWN_METHOD, `Unknown method ${String(method)}.`);
    }
  }

  #introduction({ protocolVersion }: JsonObject): JsonObject {
    return {
      protocolVersion: typeof protocolVersion === "string" ? protocolVersion : PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: "kongrade-editor", version: this.#version },
      instructions: INSTRUCTIONS,
    };
  }

  /** A refusal of the editor is an answer too: the AI reads it, and tries otherwise. */
  async #callTool(id: JsonValue, { name, arguments: given }: JsonObject): Promise<void> {
    if (typeof name !== "string" || toolNamed(name) === undefined) {
      sendError(id, WRONG_PARAMETERS, `No tool is named ${String(name)}.`);
      return;
    }
    try {
      const result = await this.#runTool(name, isJsonObject(given) ? given : {});
      sendResult(id, { content: answerParts(result) });
    } catch (error: unknown) {
      sendResult(id, { content: [{ type: "text", text: errorMessage(error) }], isError: true });
    }
  }

  async #runTool(name: string, input: JsonObject): Promise<JsonObject> {
    if (this.#link?.isOpen() !== true) {
      this.#link = await WindowLink.open();
    }
    if (this.#link !== null) {
      return await this.#link.ask(name, input);
    }
    this.#host ??= fileHost(userWorkspace(this.#projectRoot));
    return await runTool(this.#host, name, input);
  }
}

function send(message: JsonObject): void {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
}

function sendResult(id: JsonValue, result: JsonObject): void {
  send({ id, result });
}

function sendError(id: JsonValue, code: number, message: string): void {
  send({ id, error: { code, message } });
}

/** Null when the line is not a message. The AI app is told why. */
function readMessage(line: string): JsonObject | null {
  let message: JsonValue;
  try {
    message = parseJson(line);
  } catch {
    sendError(null, NOT_JSON, "This is not JSON.");
    return null;
  }
  if (!isJsonObject(message)) {
    sendError(null, NOT_A_MESSAGE, "This is not a JSON-RPC message.");
    return null;
  }
  return message;
}

/** Answers one message at a time, in order, until the AI app closes the input. */
function runMcpServer(projectRoot: string): void {
  const server = new McpServer(projectRoot);
  const lines = createInterface({ input: process.stdin });
  let answered: Promise<void> = Promise.resolve();
  lines.on("line", (line) => {
    const message = line.trim() === "" ? null : readMessage(line);
    if (message !== null) {
      answered = answered.then(() => server.answer(message));
    }
  });
  // The link with the window would keep the process alive.
  lines.on("close", () => void answered.then(() => process.exit(0)));
  process.stderr.write("Kongrade Editor's MCP server is ready.\n");
}

/** The folder of the project: the first one up that holds its package.json. */
function projectFolder(): string {
  let folder = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(folder, "package.json")) && dirname(folder) !== folder) {
    folder = dirname(folder);
  }
  return folder;
}

/** False when a test imports this file. On Windows, "c:/…" and "C:/…" are the same file. */
function isStartedProgram(): boolean {
  const [, program] = process.argv;
  if (program === undefined) {
    return false;
  }
  const started = pathToFileURL(resolve(program)).href;
  return process.platform === "win32" ? started.toLowerCase() === import.meta.url.toLowerCase() : started === import.meta.url;
}

if (isStartedProgram()) {
  runMcpServer(projectFolder());
}
