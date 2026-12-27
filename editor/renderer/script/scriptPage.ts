/**
 * The Script page: the scripts of the mod on a plane, and the settings of the chosen card at the right.
 *
 * A script is one lane, read from left to right. Its events come first, then an arrow, then its cards. A lane can split
 * in several ones that are played at the same time. A "+" adds a card where it stands.
 *
 * A card has the color of its family: events are blue, waits are grey, objects are orange and characters are violet.
 * The end of another script is dashed. The camera is red, and the band under it says how long it stays on screen.
 *
 * A script of several rules shows one row for each rule instead.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { menuFor } from "./addMenu.ts";
import { placeBands } from "./cameraBand.ts";
import { PlaneDrag } from "./planeDrag.ts";
import { laneOf } from "./scriptLane.ts";
import { drawSide } from "./scriptPanel.ts";
import { type AddAt, blocks, cardOf, placementOf, type ScriptPageParts, type ScriptPlane, shotOf, words } from "./scriptPlane.ts";

export interface ScriptPage {
  /** Shows the scripts again, because the mod has changed. */
  refresh(): void;
  /** Shows the lane of a script and the settings of its camera. */
  showCamera(block: string): void;
}

const ICON_SIZE = 16;
/** The space around the menu of a "+", in pixels. */
const MENU_GAP = 4;

export function setUpScriptPage(parts: ScriptPageParts): ScriptPage {
  const page: ScriptPlane = {
    parts,
    selected: null,
    chosenBlock: null,
    menu: null,
    tab: "properties",
    draw: () => drawPage(page),
  };
  setUpPlane(page);
  setUpNewScript(page);
  return {
    refresh: page.draw,
    showCamera: (block) => showCamera(page, block),
  };
}

/** A click beside the cards closes the menu and lets the card go. */
function setUpPlane(page: ScriptPlane): void {
  const drag = new PlaneDrag(page.parts.plane);
  page.parts.plane.addEventListener("click", () => {
    if (!drag.takesClick() && (page.menu !== null || page.selected !== null)) {
      page.menu = null;
      page.selected = null;
      page.draw();
    }
  });
}

function setUpNewScript(page: ScriptPlane): void {
  const { newScriptButton } = page.parts;
  newScriptButton.replaceChildren(icon("add", ICON_SIZE), makeElement("span", words.newScript));
  newScriptButton.title = words.newScriptHelp;
  newScriptButton.addEventListener("click", () => {
    const id = page.parts.newScript();
    if (id !== null) {
      showNewScript(page, id);
    }
  });
}

/** Shows a new script with the menu of its first event open. */
function showNewScript(page: ScriptPlane, id: string): void {
  const { plane, status } = page.parts;
  page.chosenBlock = id;
  page.selected = null;
  page.menu = { block: id, where: "event" };
  page.tab = "properties";
  page.draw();
  plane.scrollTop = plane.scrollHeight;
  // The menu is placed from where its "+" is on the screen, so it is drawn again after the scroll.
  page.draw();
  status(words.created);
}

function showCamera(page: ScriptPlane, block: string): void {
  const hasCamera = shotOf(page, block) !== null;
  page.chosenBlock = block;
  page.selected = hasCamera ? { block, where: "camera", index: 0 } : null;
  page.menu = null;
  page.tab = hasCamera ? "properties" : "scripts";
  page.draw();
  page.parts.plane.querySelector(".script-lane.current")?.scrollIntoView({ block: "nearest" });
}

function drawPage(page: ScriptPlane): void {
  const { plane, newScriptButton, document } = page.parts;
  newScriptButton.disabled = document() === null;
  forgetGoneParts(page);
  const { scrollLeft, scrollTop } = plane;
  plane.replaceChildren(...planeContent(page));
  placeBands(page);
  if (page.menu !== null) {
    showMenu(page, page.menu, { scrollLeft, scrollTop });
  }
  plane.scrollLeft = scrollLeft;
  plane.scrollTop = scrollTop;
  drawSide(page);
}

/** Lets go of what the mod no longer has: the chosen card, the chosen script, the script of the menu. */
function forgetGoneParts(page: ScriptPlane): void {
  const { selected, chosenBlock, menu } = page;
  const isGone = (block: string): boolean => placementOf(page, block) === undefined;
  const isCardGone = selected !== null && (selected.where === "camera" ? shotOf(page, selected.block) === null : cardOf(page, selected) === undefined);
  page.selected = isCardGone ? null : selected;
  page.chosenBlock = chosenBlock !== null && isGone(chosenBlock) ? null : chosenBlock;
  page.menu = menu !== null && isGone(menu.block) ? null : menu;
}

function planeContent(page: ScriptPlane): HTMLElement[] {
  const scripts = blocks(page);
  if (scripts.length > 0) {
    return scripts.map((placement) => laneOf(page, placement));
  }
  return [makeElement("p", page.parts.document() === null ? words.noMod : words.empty, "muted script-empty")];
}

/** Puts the menu under the "+" that opened it, inside the plane. */
function showMenu(page: ScriptPlane, menu: AddAt, { scrollLeft, scrollTop }: Pick<HTMLElement, "scrollLeft" | "scrollTop">): void {
  const { plane } = page.parts;
  const plus = plane.querySelector<HTMLElement>(".script-plus.open");
  if (plus === null) {
    return;
  }
  const box = menuFor(page, menu);
  plane.append(box);
  const from = plane.getBoundingClientRect();
  const { left, bottom } = plus.getBoundingClientRect();
  const lastLeft = plane.scrollWidth - box.offsetWidth - 2 * MENU_GAP;
  box.style.left = `${Math.max(MENU_GAP, Math.min(left - from.left + scrollLeft, lastLeft))}px`;
  box.style.top = `${bottom - from.top + scrollTop + MENU_GAP}px`;
}
