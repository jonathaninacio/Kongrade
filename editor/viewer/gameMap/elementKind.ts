/**
 * The word that the lists of elements show after each name, to say what kind of element it is.
 */

import { editModeOf, isDistantView } from "./editModes.ts";
import type { SceneObject } from "./mapTypes.ts";
import { terrainToolRole, type TerrainToolRole } from "./terrainTools.ts";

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

/** The kinds that the class of an object tells. */
const KINDS_BY_CLASS: readonly (readonly [RegExp, ElementKind])[] = [
  [/^(Switch(And|Or)|StageSwitch|SyncSwitchDirector)/, "Switch"],
  [/Camera$/, "Camera"],
];

type KindInput = Pick<SceneObject, "list" | "className" | "unitName" | "pieceGeometry" | "fields"> &
  Partial<Pick<SceneObject, "piecePrimitive" | "isEraser" | "modelName">>;

export function elementKind(object: KindInput): ElementKind {
  const { list, pieceGeometry, piecePrimitive = null } = object;
  if (pieceGeometry !== null || piecePrimitive !== null) {
    return object.isEraser === true ? "Eraser" : "Piece";
  }
  switch (list) {
    case "VoxelObjList":
      return TOOL_KINDS[terrainToolRole(object)];
    case "AreaList":
      return "Area";
    default:
      return kindOfPlacedObject(object);
  }
}

function kindOfPlacedObject(object: KindInput): ElementKind {
  const { className, unitName } = object;
  if (className.startsWith("Npc")) {
    return "NPC";
  }
  if (isDistantView(object)) {
    return "Sky";
  }
  const name = className === "" ? unitName : className;
  const known = KINDS_BY_CLASS.find(([pattern]) => pattern.test(name));
  return known?.[1] ?? (editModeOf({ ...object, ignoredByGame: false }) === "scene" ? "Object" : "Marker");
}
