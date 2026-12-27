/**
 * The link with the AI that the user chose. Its server (editor/ai/mcpServer.ts) sends what the AI asks, on a channel of
 * this computer only (editor/viewer/aiLink/aiLinkPath.ts). The page does it as one of its own actions, and its answer
 * goes back.
 *
 * One editor listens at a time. When a second one is open, the AI works with the first.
 */

import { existsSync, unlinkSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import type { BrowserWindow } from "electron";
import { errorMessage } from "../../core/errorMessage.ts";
import { isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import { aiLinkPath } from "../viewer/aiLink/aiLinkPath.ts";
import type { AiLinkAnswer, AiLinkCommand } from "../viewer/aiLink/aiLinkTypes.ts";
import { onRequest } from "./requests.ts";

/** In characters. The longest message is a file of texts to import (20 MB). */
const LONGEST_MESSAGE = 64 * 1024 * 1024;

/** Who waits for an answer of the page, and the number that the server gave to its request. */
interface Waiting {
  readonly socket: Socket;
  readonly id: JsonValue | undefined;
}

/** By the number that the page knows: two servers can use the same numbers. */
const waiting = new Map<number, Waiting>();
let nextId = 1;

/** Listens to the AI until the window is closed. */
export function startAiLink(window: BrowserWindow): void {
  const path = aiLinkPath();
  if (!removeOldChannel(path)) {
    return;
  }
  const server = createServer((socket) => {
    socket.setEncoding("utf-8");
    socket.on("error", () => socket.destroy());
    listenByLine(socket, (line) => passToPage(line, socket, window));
  });
  server.on("error", (error) => console.error(`The AI link is not open: ${errorMessage(error)}`));
  server.listen(path);
  window.on("closed", () => server.close());
}

/**
 * Outside Windows the channel is a file, which stays when the editor stops by accident. False when it cannot be
 * removed.
 */
function removeOldChannel(path: string): boolean {
  if (process.platform === "win32" || !existsSync(path)) {
    return true;
  }
  try {
    unlinkSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Gives each whole line that arrives. A message can arrive in several pieces. */
function listenByLine(socket: Socket, onLine: (line: string) => void): void {
  let unfinished = "";
  socket.on("data", (piece: string) => {
    const lines = (unfinished + piece).split("\n");
    unfinished = lines.pop() ?? "";
    if (unfinished.length > LONGEST_MESSAGE) {
      socket.destroy();
      return;
    }
    lines.forEach(onLine);
  });
}

function passToPage(line: string, socket: Socket, window: BrowserWindow): void {
  const message = readMessage(line);
  if (message === null) {
    return;
  }
  const { id, tool, input } = message;
  if (typeof tool !== "string" || window.isDestroyed()) {
    tellServer({ socket, id }, { ok: false, error: "The editor's window is not open." });
    return;
  }
  const command: AiLinkCommand = { id: nextId++, tool, input: isJsonObject(input) ? input : {} };
  waiting.set(command.id, { socket, id });
  window.webContents.send("viewer:aiCommand", command);
}

/** Null when the line is not a message. */
function readMessage(line: string): JsonObject | null {
  try {
    const message = parseJson(line);
    return isJsonObject(message) ? message : null;
  } catch {
    return null;
  }
}

export function answerAiRequests(): void {
  onRequest("aiAnswer", (_request, answer) => {
    const { id, ok, result, error } = isJsonObject(answer) ? answer : {};
    const asker = typeof id === "number" ? waiting.get(id) : undefined;
    if (typeof id !== "number" || asker === undefined) {
      return;
    }
    waiting.delete(id);
    tellServer(asker, ok === true ? { ok, result } : { ok: false, error: typeof error === "string" ? error : "Refused." });
  });
}

type Outcome = Omit<Extract<AiLinkAnswer, { ok: true }>, "id"> | Omit<Extract<AiLinkAnswer, { ok: false }>, "id">;

function tellServer({ socket, id }: Waiting, outcome: Outcome): void {
  if (!socket.destroyed) {
    socket.write(`${JSON.stringify({ id, ...outcome })}\n`);
  }
}
