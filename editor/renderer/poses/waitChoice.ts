/**
 * The menu that gives a copied character another wait. A choice only plays the wait. The button "Save" gives it to the
 * copy.
 */

import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import type { NpcPoseData } from "../../viewer/gameModels/npcPoseData.ts";
import { text } from "../strings.ts";

export class WaitChoice {
  readonly element = makeElement("div", "", "pose-wait-row");
  readonly #menu = makeElement("select", "", "pose-wait");
  readonly #saveButton = makeElement("button", text.npcPose.saveWait, "primary pose-save-wait");
  /** The wait that the copy has now. */
  #saved: number | null = null;
  /** The wait that is played to try it, or null when the copy's own wait is played. */
  #tried: number | null = null;

  constructor(play: () => void, save: (waitAnim: number) => void) {
    const name = makeElement("label", text.npcPose.wait);
    this.#menu.id = "pose-wait";
    name.htmlFor = this.#menu.id;
    this.#saveButton.type = "button";
    this.#saveButton.title = text.npcPose.saveWaitHelp;
    this.element.title = text.npcPose.waitHelp;
    this.element.append(name, this.#menu, this.#saveButton);
    this.#menu.addEventListener("change", () => {
      this.#try();
      play();
    });
    this.#saveButton.addEventListener("click", () => {
      if (this.#tried !== null) {
        save(this.#tried);
      }
    });
  }

  get tried(): number | null {
    return this.#tried;
  }

  /** Shows the waits that the game has for this character. Without such a list, the menu is hidden. */
  show({ waitAnim, waitList }: NpcPoseData): void {
    if (this.#tried === null) {
      this.#saved = waitAnim;
    }
    this.#menu.replaceChildren(...(waitList ?? []).map((command, place) => makeOption(String(place), text.npcPose.waitChoice(place, command))));
    this.#menu.value = waitAnim === null ? "" : String(waitAnim);
    this.element.hidden = waitList === null;
    this.#showSaveButton();
  }

  #try(): void {
    const chosen = Number(this.#menu.value);
    this.#tried = chosen === this.#saved ? null : chosen;
    this.#showSaveButton();
  }

  #showSaveButton(): void {
    this.#saveButton.disabled = this.#tried === null;
  }
}
