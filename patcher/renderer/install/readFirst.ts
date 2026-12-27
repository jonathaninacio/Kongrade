/**
 * The message that asks the user to read the disclaimer before the first install.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import { openParameters } from "../parameters/parameters.ts";
import { text } from "../strings.ts";

export function askToReadDisclaimer(): void {
  const { title, message, open, later } = text.readFirst;
  askConfirm({ title, message, confirm: open, cancel: later, danger: false }, (yes) => {
    if (yes) {
      openParameters();
    }
  });
}
