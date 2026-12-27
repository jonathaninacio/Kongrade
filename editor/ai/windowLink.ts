/**
 * The link of the AI's server with the editor's open window (editor/main/aiLink.ts), on a channel of this computer
 * only. The window does what is asked, one tool at a time.
 */

import { connect, type Socket } from "node:net";
import { isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../core/formats/json.ts";
import { aiLinkPath } from "../viewer/aiLink/aiLinkPath.ts";

/** What waits for the window's answer. */
interface Waiting {
  readonly done: (result: JsonObject) => void;
  readonly refused: (error: Error) => void;
}

export class WindowLink {
  readonly #socket: Socket;
  readonly #waiting = new Map<JsonValue | undefined, Waiting>();
  #nextId = 1;
  #unfinished = "";

  private constructor(socket: Socket) {
    this.#socket = socket;
    socket.setEncoding("utf-8");
    socket.on("data", (piece: string) => this.#listen(piece));
    socket.on("close", () => this.#end());
  }

  /** Null when no window is open. */
  static open(): Promise<WindowLink | null> {
    return new Promise((done) => {
      const socket = connect(aiLinkPath());
      socket.once("connect", () => done(new WindowLink(socket)));
      socket.once("error", () => done(null));
    });
  }

  isOpen(): boolean {
    return !this.#socket.destroyed;
  }

  ask(tool: string, input: JsonObject): Promise<JsonObject> {
    return new Promise((done, refused) => {
      const id = this.#nextId++;
      this.#waiting.set(id, { done, refused });
      this.#socket.write(`${JSON.stringify({ id, tool, input })}\n`);
    });
  }

  /** An answer can arrive in several pieces. Each one ends with a new line. */
  #listen(piece: string): void {
    const lines = (this.#unfinished + piece).split("\n");
    this.#unfinished = lines.pop() ?? "";
    lines.forEach((line) => this.#receive(line));
  }

  #receive(line: string): void {
    const answer = parseJson(line);
    if (!isJsonObject(answer)) {
      return;
    }
    const { id, ok, result, error } = answer;
    const asked = this.#waiting.get(id);
    this.#waiting.delete(id);
    if (ok === true) {
      asked?.done(isJsonObject(result) ? result : {});
    } else {
      asked?.refused(new Error(typeof error === "string" ? error : "Refused."));
    }
  }

  #end(): void {
    for (const { refused } of this.#waiting.values()) {
      refused(new Error("The editor was closed."));
    }
    this.#waiting.clear();
  }
}
