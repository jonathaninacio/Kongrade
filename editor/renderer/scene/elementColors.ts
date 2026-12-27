/**
 * The colours of the elements that the editor shows with a simple shape.
 */

import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { THEME_3D } from "../theme.ts";
import { ADDED_COLOR } from "./lookOpacity.ts";

export const MARKER_COLORS = THEME_3D.markers;

/** The colour of an object without a model. A character and a banana have the same colour in every mode. */
export function markerColor(object: SceneObject, mode: EditMode): number {
  if (object.addedByPatch) {
    return ADDED_COLOR;
  }
  if (object.className.startsWith("Npc")) {
    return MARKER_COLORS.npc;
  }
  return object.unitName.includes("Bananamond") ? MARKER_COLORS.banana : MARKER_COLORS[mode];
}

/** Green for a shape that adds ground, red for one that digs, blue for the others. */
export function terrainShapeColor(object: SceneObject): number {
  const editMode = object.fields["VoxelEditMode"];
  if (editMode === "Write") {
    return THEME_3D.shapeAdd;
  }
  return editMode === "Erase" || editMode === "Dig" ? THEME_3D.shapeDig : THEME_3D.markers.area;
}
