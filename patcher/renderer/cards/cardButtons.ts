/**
 * What the user can do on a card: remove a mod, or leave the mandatory one out.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import { dialogButton } from "../../../ui/dialog.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModCard } from "../../patcherTypes.ts";
import { api } from "../patcherApi.ts";
import { takeAnswer } from "../shownStatus.ts";
import { text } from "../strings.ts";

/** Takes the mod off the list, when the user confirms. */
export function removeButton({ id, name }: ModCard): HTMLButtonElement {
  const button = dialogButton("", "icon-button mod-remove");
  button.title = text.remove;
  button.setAttribute("aria-label", text.remove);
  button.append(icon("trash", 18));
  button.addEventListener("click", () => {
    askConfirm({ title: text.removeTitle, message: text.removeMessage(name), confirm: text.removeConfirm, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        void api.removeMod(id).then(takeAnswer);
      }
    });
  });
  return button;
}

/** "Active", on the card of the mandatory mod. Without the tick, Install leaves this mod out. */
export function activeCheckbox({ name }: ModCard, isLeftOut: boolean): HTMLElement {
  const words = text.leftOut;
  const line = makeElement("label", "", "mod-active");
  line.title = isLeftOut ? words.putBackTip : words.leaveTip;
  const box = makeElement("input");
  box.type = "checkbox";
  box.id = "modatory-active";
  box.checked = !isLeftOut;
  const leaveOut = (isOut: boolean): void => void api.setModatoryLeftOut(isOut).then(takeAnswer);
  box.addEventListener("change", () => {
    if (box.checked) {
      leaveOut(false);
      return;
    }
    askConfirm({ title: words.title, message: words.message(name), confirm: words.confirm, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        leaveOut(true);
      } else {
        box.checked = true;
      }
    });
  });
  line.append(box, makeElement("span", words.active));
  return line;
}
