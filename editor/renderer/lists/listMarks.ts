/**
 * The small marks before a name in the lists.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";

/** A small square of one colour. */
export function colourSwatch(color: string): HTMLElement {
  const swatch = makeElement("span", "", "list-swatch");
  swatch.style.background = color;
  return swatch;
}

/** "MOD", before the name of an element that the mod adds to a map of the game. */
export function modMark(): HTMLElement {
  const mark = makeElement("span", text.modMark, "mod-mark");
  mark.title = text.modMarkHelp;
  return mark;
}
