/**
 * How the patcher answers its page. Each request has the name of a function of `PatcherApi`, and TypeScript checks that
 * the answer is the one that this function gives.
 */

import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { ownPageRequests } from "../../core/app/pageRequests.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import type { PatcherApi } from "../patcherTypes.ts";
import { PAGE } from "./program.ts";

/** What a function of `PatcherApi` gives, or the promise of it. */
type AnswerOf<Name extends keyof PatcherApi> = ReturnType<PatcherApi[Name]> | Awaited<ReturnType<PatcherApi[Name]>>;

const requests = ownPageRequests(ipcMain, PAGE);

export function onRequest<Name extends keyof PatcherApi>(
  name: Name,
  answer: (request: IpcMainInvokeEvent, ...given: (JsonValue | undefined)[]) => AnswerOf<Name>,
): void {
  requests.onRequest(`patcher:${name}`, answer);
}
