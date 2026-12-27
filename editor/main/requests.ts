/**
 * How the editor answers its page. Each request has the name of a function of `ViewerApi`, and TypeScript checks that
 * the answer is the one that this function gives.
 */

import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { ownPageRequests, type SentValue } from "../../core/app/pageRequests.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import type { ViewerApi } from "../viewer/api/viewerApi.ts";
import { PAGE } from "./program.ts";

/** What a function of `ViewerApi` gives, or the promise of it. */
type AnswerOf<Name extends keyof ViewerApi> = ReturnType<ViewerApi[Name]> | Awaited<ReturnType<ViewerApi[Name]>>;

const requests = ownPageRequests(ipcMain, PAGE);

/** Answers a request that sends JSON only. */
export function onRequest<Name extends keyof ViewerApi>(
  name: Name,
  answer: (request: IpcMainInvokeEvent, ...given: (JsonValue | undefined)[]) => AnswerOf<Name>,
): void {
  requests.onRequest(`viewer:${name}`, answer);
}

/** Answers a request that also sends files. */
export function onFileRequest<Name extends keyof ViewerApi>(name: Name, answer: (request: IpcMainInvokeEvent, ...given: SentValue[]) => AnswerOf<Name>): void {
  requests.onFileRequest(`viewer:${name}`, answer);
}
