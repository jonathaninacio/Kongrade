/**
 * The line that names an element of the map and selects it when it is clicked.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { select } from "../map/selectElement.ts";

export function objectLink(object: SceneObject, prefix = "", showProperties = true): HTMLDivElement {
  const row = makeElement("div", `${prefix}${object.label}`, "link");
  row.title = `${object.className} · ${object.id}`;
  row.addEventListener("click", (event) => select(object, !event.shiftKey, showProperties, event.shiftKey));
  return row;
}
