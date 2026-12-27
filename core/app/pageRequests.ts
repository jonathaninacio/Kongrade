/**
 * The requests that a page sends to its app, and their answers.
 *
 * A page shows mods made by other people, so an app never trusts what its page sends. Two things are checked here: that
 * the request comes from the app's own page, and that what it sends is JSON or files. Each answer then checks the rest.
 */

import { isJsonObject, type JsonValue } from "../formats/json.ts";

/** Files that a page sends: their bytes, by their path. */
export type SentFiles = ReadonlyMap<string, Uint8Array>;

/** What a page can send. */
export type SentValue = JsonValue | Uint8Array | SentFiles | undefined;

/** Who sends a request. This is the part of Electron's event that is used here. */
interface PageRequest {
  readonly senderFrame: { readonly url: string; readonly parent: object | null } | null;
}

/** The part of Electron's `ipcMain` that is used here. */
interface RequestChannels<Request> {
  handle(channel: string, listener: (request: Request, ...given: unknown[]) => unknown): void;
}

/** The two ways to answer a page. */
export interface PageRequests<Request> {
  /** For a request that sends JSON only. */
  readonly onRequest: <Answer>(channel: string, answer: (request: Request, ...given: (JsonValue | undefined)[]) => Answer) => void;
  /** For a request that also sends files. */
  readonly onFileRequest: <Answer>(channel: string, answer: (request: Request, ...given: SentValue[]) => Answer) => void;
}

/** Answers the requests of the page at the address `page`, and refuses all the others. */
export function ownPageRequests<Request extends PageRequest>(channels: RequestChannels<Request>, page: string): PageRequests<Request> {
  return {
    onRequest: (channel, answer) => {
      channels.handle(channel, (request, ...given) => {
        checkSender(request, page);
        return answer(request, ...given.map(readSentJson));
      });
    },
    onFileRequest: (channel, answer) => {
      channels.handle(channel, (request, ...given) => {
        checkSender(request, page);
        return answer(request, ...given.map(readSentValue));
      });
    },
  };
}

/** Stops when a request comes from another page, or from a frame inside the page. */
function checkSender({ senderFrame }: PageRequest, page: string): void {
  if (senderFrame === null || senderFrame.parent !== null || withoutMark(senderFrame.url) !== page) {
    throw new Error("This request does not come from the app's own page.");
  }
}

/** An address without the place in the page that it leads to ("#mods"). */
function withoutMark(address: string): string {
  return address.replace(/#.*$/s, "");
}

function readSentJson(value: unknown): JsonValue | undefined {
  if (value !== undefined && !isJson(value)) {
    throw new Error("The page sent something that is not JSON.");
  }
  return value;
}

function readSentValue(value: unknown): SentValue {
  return value instanceof Uint8Array || isFiles(value) ? value : readSentJson(value);
}

function isFiles(value: unknown): value is SentFiles {
  return value instanceof Map && [...value].every(([path, bytes]) => typeof path === "string" && bytes instanceof Uint8Array);
}

function isJson(value: unknown): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return true;
  }
  if (Array.isArray(value)) {
    return value.every(isJson);
  }
  return isPlainObject(value) && Object.values(value).every((field) => field === undefined || isJson(field));
}

/** False for an object that is more than its fields, such as bytes, a date or a map. */
function isPlainObject(value: unknown): value is object {
  return isJsonObject(value) && Object.prototype.toString.call(value) === "[object Object]";
}
