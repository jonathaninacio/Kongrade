/**
 * The row of an element in a list.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { pieceSquare } from "../materials/terrainMaterials.ts";
import { dragRow } from "./draggedElements.ts";
import type { ElementList, ListEntry } from "./listEntry.ts";
import { colourSwatch, modMark } from "./listMarks.ts";

/** Makes the row of an element, and keeps it in the rows of the list. In a fold, the row can have another name. */
export function listRow<Key>(
  list: Pick<ElementList<Key>, "rows" | "isSelected" | "addToGroup">,
  entry: ListEntry<Key>,
  name = entry.label,
  hasKind = true,
): HTMLElement {
  const { key, label, kind, terms, added, pin, select, focus, openMenu, dragged } = entry;
  const row = makeElement("div", "", "list-row");
  row.append(...marksOf(entry), makeElement("span", name, "row-name"), ...(hasKind ? [makeElement("span", kind, "element-kind")] : []));
  row.title = [label, ...terms].filter((value) => value !== "").join(" · ");
  row.classList.toggle("pinned", pin !== null);
  row.classList.toggle("tunnel", pin === "tunnel");
  row.classList.toggle("added", added);
  row.classList.toggle("selected", list.isSelected(key));
  row.addEventListener("click", ({ shiftKey }) => select(shiftKey));
  row.addEventListener("dblclick", () => focus());
  if (openMenu !== undefined) {
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openMenu(event);
    });
  }
  if (dragged !== undefined && list.addToGroup !== undefined) {
    dragRow(row, dragged);
  }
  list.rows.set(key, row);
  return row;
}

/** The square of its colour, its pin and its "MOD", when it has them. */
function marksOf<Key>({ slots, color, pin, hasModMark }: ListEntry<Key>): Element[] {
  const square = color === undefined ? pieceSquare(slots) : colourSwatch(color);
  return [...(square === null ? [] : [square]), ...(pin === null ? [] : [icon("pin", 12)]), ...(hasModMark ? [modMark()] : [])];
}
