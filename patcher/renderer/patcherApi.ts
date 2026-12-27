/**
 * What the page can ask the main program. The page itself cannot read any file.
 */

import type { PatcherApi, PatcherRefusal } from "../patcherTypes.ts";

declare global {
  interface Window {
    readonly patcher: PatcherApi;
  }
}

export const api = window.patcher;

export function isRefusal(answer: object): answer is PatcherRefusal {
  return "refused" in answer;
}
