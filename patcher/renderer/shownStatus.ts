/**
 * What the main program said last of the mods and of the game. The page shows it.
 */

import { showMessage } from "../../ui/confirmDialog.ts";
import type { PatcherRefusal, PatcherStatus } from "../patcherTypes.ts";
import { isRefusal } from "./patcherApi.ts";
import { text } from "./strings.ts";

type Draw = (status: PatcherStatus) => void;

/** Null until the first answer of the main program. */
let shown: PatcherStatus | null = null;
let draw: Draw = () => {};

/** `drawStatus` is called each time there is a new status to show. */
export function setUpStatus(drawStatus: Draw): void {
  draw = drawStatus;
}

export function shownStatus(): PatcherStatus | null {
  return shown;
}

export function showStatus(status: PatcherStatus): void {
  shown = status;
  draw(status);
}

/** Shows the same status again, to put back what the user moved or ticked. */
export function showStatusAgain(): void {
  if (shown !== null) {
    draw(shown);
  }
}

/** Shows the answer of the main program: the new status, or why it refused. False when it refused. */
export function takeAnswer(answer: PatcherStatus | PatcherRefusal): answer is PatcherStatus {
  if (isRefusal(answer)) {
    showMessage({ title: text.refusedTitle, message: answer.refused, close: text.ok });
    showStatusAgain();
    return false;
  }
  showStatus(answer);
  return true;
}
