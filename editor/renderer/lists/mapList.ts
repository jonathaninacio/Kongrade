/**
 * The list of the elements of the map shown in View.
 */

import { elementKind } from "../../viewer/gameMap/elementKind.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { isLoaded } from "../map/loadedSublayer.ts";
import { mapState } from "../map/mapState.ts";
import { select } from "../map/selectElement.ts";
import { pieceMaterialNames } from "../scene/drawnElements.ts";
import { results, searchInput } from "../window/pageElements.ts";
import { fillElementList } from "./elementList.ts";
import type { ListEntry } from "./listEntry.ts";

const rows = new Map<SceneObject, HTMLElement>();

/** Fills the list again. It holds the elements of all the modes, those that the open mod adds first. */
export function showResults(): void {
  if (mapState.current === null) {
    results.replaceChildren();
    rows.clear();
    return;
  }
  const loaded = mapState.current.objects.filter((object) => isLoaded(object));
  const ordered = [...loaded.filter((object) => object.addedByPatch), ...loaded.filter((object) => !object.addedByPatch)];
  fillElementList({
    container: results,
    rows,
    entries: ordered.map(entryOf),
    search: searchInput.value,
    isSelected: (object) => mapState.selection.includes(object),
  });
}

function entryOf(object: SceneObject): ListEntry<SceneObject> {
  return {
    key: object,
    label: object.label,
    kind: elementKind(object),
    terms: [object.className, object.unitName, object.id],
    slots: object.pieceGeometry === null ? [] : (pieceMaterialNames.get(object.pieceGeometry) ?? []),
    added: object.addedByPatch,
    hasModMark: false,
    pin: null,
    position: object.position,
    select: (add) => select(object, false, false, add),
    focus: () => select(object, true, false),
  };
}

/** Shows another selection in the list, without filling it again. */
export function highlightResults(previous: readonly SceneObject[], next: readonly SceneObject[]): void {
  for (const object of previous) {
    rows.get(object)?.classList.remove("selected");
  }
  for (const object of next) {
    rows.get(object)?.classList.add("selected");
  }
}

/** Runs once, when the window opens. */
export function setUpMapList(): void {
  searchInput.addEventListener("input", showResults);
}
