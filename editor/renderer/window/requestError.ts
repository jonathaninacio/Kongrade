/** An error of the main program, as the window shows it. */

import { errorMessage } from "../../../core/errorMessage.ts";

/** The words that Electron writes before the ones of the main program. */
const ELECTRON_WORDS = /^Error invoking remote method '[^']+': (?:\w*Error: )?/;

export function requestErrorText(error: unknown): string {
  return errorMessage(error).replace(ELECTRON_WORDS, "");
}
