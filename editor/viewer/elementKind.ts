/**
 * The one word the info window's list shows after an element's name, saying what kind of element it is,
 * the same in View and in Create.
 *
 * Plain function on plain data, without dependencies on the window.
 */

import { editModeOf, isDistantView, terrainToolRole, type TerrainToolRole } from "./editModes.ts";
import type { SceneObject } from "./sceneData.ts";

export type ElementKind =
  | "Piece"
  | "Eraser"
  | "Write"
  | "Dig"
  | "Rain"
  | "Paint"
  | "Wet"
  | "Hint"
  | "Area"
  | "NPC"
  | "Switch"
  | "Camera"
  | "Sky"
  | "Object"
  | "Marker";

const TOOL_KINDS: Readonly<Record<TerrainToolRole, ElementKind>> = { add: "Write", dig: "Dig", rain: "Rain", paint: "Paint", wet: "Wet", hint: "Hint" };

type KindInput = Pick<SceneObject, "list" | "className" | "unitName" | "pieceGeometry" | "fields"> &
  Partial<Pick<SceneObject, "piecePrimitive" | "isEraser" | "modelName" | "ignoredByGame">>;

/** What kind of element it is: a voxel piece, a terrain tool by its role, an area, an NPC, a switch, a camera… */
export function elementKind(object: KindInput): ElementKind {
  if (object.pieceGeometry !== null || (object.piecePrimitive !== undefined && object.piecePrimitive !== null)) {
    return object.isEraser === true ? "Eraser" : "Piece";
  }
  if (object.list === "VoxelObjList") {
    return TOOL_KINDS[terrainToolRole(object)];
  }
  if (object.list === "AreaList") {
    return "Area";
  }
  if (object.className.startsWith("Npc")) {
    return "NPC";
  }
  if (isDistantView(object)) {
    return "Sky";
  }
  const name = object.className !== "" ? object.className : object.unitName;
  if (/^(Switch(And|Or)|StageSwitch|SyncSwitchDirector)/.test(name)) {
    return "Switch";
  }
  if (/Camera$/.test(name)) {
    return "Camera";
  }
  return editModeOf({ ...object, ignoredByGame: false }) === "scene" ? "Object" : "Marker";
}
