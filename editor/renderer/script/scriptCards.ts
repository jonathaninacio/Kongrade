/**
 * Draws the cards of a script: its events, its actions, and its camera.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { cameraOfShot } from "../../viewer/scripts/sceneOfScript.ts";
import { scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { isEventSet, SCRIPT_COLORS, type ScriptCard, type ScriptEvent } from "../../viewer/scripts/scriptTypes.ts";
import { FAMILY, PICTURE } from "./scriptCardLook.ts";
import { isNpc, labelOf, placementOf, ruleName, sameSpot, type ScriptPlane, shotOf, type Spot, words } from "./scriptPlane.ts";

const PICTURE_SIZE = 15;
const ARROW_SIZE = 14;

export function arrowSign(): HTMLSpanElement {
  const span = makeElement("span", "", "script-arrow");
  span.append(icon("chevronRight", ARROW_SIZE));
  return span;
}

/** The card of the camera. Empty when the script shows no camera. */
export function cameraCard(page: ScriptPlane, block: string): HTMLButtonElement[] {
  const shot = shotOf(page, block);
  const document = page.parts.document();
  if (shot === null || document === null) {
    return [];
  }
  const camera = cameraOfShot(document, shot);
  const button = makeElement("button", "", "script-card family-camera");
  button.classList.toggle("unset", camera === undefined);
  button.append(icon(PICTURE.camera, PICTURE_SIZE), makeElement("b", words.kinds.camera.card), makeElement("span", camera?.label ?? words.choose));
  makeSelectable(page, button, { block, where: "camera", index: 0 });
  return [button];
}

/** The card of an event or of an action. `late` says that it plays after the camera went back to DK. */
export function cardButton(page: ScriptPlane, card: ScriptEvent | ScriptCard, spot: Spot, late = false): HTMLButtonElement {
  const staysForever = card.kind === "appear" && isNpc(page, card.target);
  const title = card.kind === "wait" ? `${card.seconds} s` : staysForever ? words.appearsPermanently : words.kinds[card.kind].card;
  const button = makeElement("button", "", `script-card family-${FAMILY[card.kind]}`);
  button.classList.toggle("unset", isUnset(page, card));
  button.classList.toggle("late", late);
  button.append(icon(PICTURE[card.kind], PICTURE_SIZE), makeElement("b", title), ...cardLine(page, card, spot.block));
  if (staysForever) {
    button.title = words.permanentHelp;
  }
  makeSelectable(page, button, spot);
  return button;
}

/** Whether the author still has something to choose on the card. */
function isUnset(page: ScriptPlane, card: ScriptEvent | ScriptCard): boolean {
  switch (card.kind) {
    case "wait":
      return false;
    case "bananas":
      return !isEventSet(card) || page.parts.bananas() === 0;
    case "replace":
      return card.from === "" || card.to === "";
    default:
      return card.target === "";
  }
}

/** The second line of a card: the element, the script or the number that the author chose. */
function cardLine(page: ScriptPlane, card: ScriptEvent | ScriptCard, block: string): HTMLElement[] {
  const nameOf = (id: string): string => (id === "" ? words.choose : labelOf(page, id));
  switch (card.kind) {
    case "wait":
      return [];
    case "replace":
      return [makeElement("span", `${nameOf(card.from)} → ${nameOf(card.to)}`)];
    case "script":
      return [card.target === "" ? makeElement("span", words.choose) : otherScriptLine(page, card.target)];
    case "rule":
      return [makeElement("span", card.target === "" ? words.choose : ruleName(page, block, card.target))];
    case "bananas":
      return [makeElement("span", words.bananaCount(card.count, page.parts.bananas()))];
    default:
      return [makeElement("span", nameOf(card.target))];
  }
}

/** The name of another script, after a square of its colour. */
function otherScriptLine(page: ScriptPlane, id: string): HTMLElement {
  const other = placementOf(page, id);
  const square = makeElement("span", "", "script-square small");
  square.style.background = SCRIPT_COLORS[other === undefined ? "white" : scriptOf(other).color];
  const line = makeElement("span");
  line.append(square, labelOf(page, id));
  return line;
}

/** A click on the card shows its settings in the panel. */
function makeSelectable(page: ScriptPlane, button: HTMLButtonElement, spot: Spot): void {
  button.classList.toggle("selected", sameSpot(page.selected, spot));
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    page.selected = spot;
    page.chosenBlock = spot.block;
    page.menu = null;
    page.tab = "properties";
    page.draw();
  });
}
