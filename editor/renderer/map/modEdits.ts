/**
 * What the user changed in a mod opened in View, and whether it can be saved.
 * The moves wait in `movedPlacements`. Save writes them into the mod.
 */

import type { TransformEdit } from "../../../core/bnzon/transformEdit.ts";
import { isJsonObject } from "../../../core/formats/json.ts";
import { plainValue } from "../../../core/formats/plainFields.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { ModDetails, PatchSummary } from "../../viewer/api/modFileTypes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { text } from "../strings.ts";
import { saveModButton } from "../window/pageElements.ts";
import { mapState } from "./mapState.ts";

/** The value that each tool changes. */
export const TOOL_FIELDS = { move: "position", rotate: "rotation", scale: "scale" } as const;

/** The places of the moved elements, by Id: when the map opened, and now. */
export const openedPlacements = new Map<string, Placement>();
export const movedPlacements = new Map<string, Placement>();

export function placementOf(object: SceneObject): Placement {
  return { position: [...object.position], rotation: [...object.rotation], scale: [...object.scale] };
}

/**
 * The moves to save. Each one is about one axis of an element that moved. "expected" is the value when the map was
 * opened.
 */
export function pendingMoves(): TransformEdit[] {
  const map = mapState.openMod?.map;
  const scenario = mapState.current?.scenario;
  if (map === undefined || scenario === undefined) {
    return [];
  }
  const moves: TransformEdit[] = [];
  for (const [id, placement] of movedPlacements) {
    const object = mapState.objectsById.get(id);
    if (object === undefined) {
      continue;
    }
    for (const [field, key] of [["Translate", "position"], ["Rotate", "rotation"], ["Scale", "scale"]] as const) {
      const stored = object.fields[field];
      for (const [index, axis] of ([[0, "X"], [1, "Y"], [2, "Z"]] as const)) {
        const expected = isJsonObject(stored) ? plainValue(stored[axis]) : undefined;
        const value = placement[key][index];
        if (typeof expected === "number") {
          moves.push({ map, scenario, list: object.list, objectId: id, field, axis, expected, value });
        } else if (Math.abs(value - (openedPlacements.get(id)?.[key][index] ?? value)) > 0) {
          throw new Error(text.cannotMove(object.label, `${field}.${axis}`));
        }
      }
    }
  }
  return moves;
}

export function detailsOf(mod: PatchSummary): ModDetails {
  const { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes } = mod;
  return { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes };
}

function detailsValid(details: ModDetails): boolean {
  return details.name.trim() !== "" && details.author.trim() !== "" && Number.isInteger(details.layerCount) && details.layerCount >= 1;
}

/** The details as the form shows them: a field without a value is empty. */
function shownDetails(details: ModDetails): string {
  return JSON.stringify(Object.values(details).map((value) => value ?? ""));
}

function canSaveDetails(): boolean {
  if (mapState.openMod === null || mapState.modEdits === null) {
    return false;
  }
  return detailsValid(mapState.modEdits) && shownDetails(mapState.modEdits) !== shownDetails(detailsOf(mapState.openMod));
}

/** Save can be used when the details changed and are right, or when an element moved. */
export function canSave(): boolean {
  if (mapState.openMod === null) {
    return false;
  }
  return canSaveDetails() || (movedPlacements.size > 0 && (mapState.modEdits === null || detailsValid(mapState.modEdits)));
}

export function updateSaveButton(): void {
  saveModButton.disabled = !canSave();
}
