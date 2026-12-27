/**
 * The modes of the 3D view. Each object of a map is in one mode, and the user can only click the objects of the current
 * mode. The other ones are pale, or hidden.
 *
 *   - "scene": what the player sees: the ground, and the objects that have a model;
 *   - "source": what the ground is made from: the shapes that add or dig some, the erasers, and the objects that change
 *     its materials;
 *   - "area": the volumes that do something to what is inside: water, death, a camera, music;
 *   - "action": what makes things happen: the switches, the cameras, the effects, the lights, and all the objects that
 *     have no model.
 */

import type { SceneObject } from "./mapTypes.ts";

export const EDIT_MODES = ["scene", "source", "area", "action"] as const;
export type EditMode = (typeof EDIT_MODES)[number];

/** The classes of the mode "action". */
const ACTION_CLASS = new RegExp(
  [
    "^(Switch(And|Or)|StageSwitch|SyncSwitchDirector|AllDeadWatcher|.*Watcher$|.*Director$|.*Camera$|EffectObj|Demo|Timer|MissionPoint",
    "|RandomPutSelector|.*LightActor$|PlacementLightAttenuator|LightShaft|SuccessSePlay|PadRumble|SubRouteObj|SoundObj|AtmosScatter|GraphicsEnvChange)",
  ].join(""),
);
/** The areas that make the ground wet are with the ground in the game. For the user, they are areas. */
const WET_AREA = "WetArea";
/**
 * The class of the two boxes that turn some ground into other ground. They have no model, but the player sees what they
 * do.
 */
const RECYCLE_CLASS = "RecycleVoxel";

type ModeInput = Pick<SceneObject, "list" | "className" | "unitName" | "pieceGeometry"> &
  Partial<Pick<SceneObject, "piecePrimitive" | "ignoredByGame" | "isEraser" | "modelName">>;

export function editModeOf(object: ModeInput): EditMode {
  const { list, className, pieceGeometry, piecePrimitive = null } = object;
  if (object.ignoredByGame === true || object.isEraser === true) {
    return "source";
  }
  if (pieceGeometry !== null || piecePrimitive !== null) {
    return "scene";
  }
  if (list === "VoxelObjList") {
    return className.includes(WET_AREA) ? "area" : "source";
  }
  return list === "AreaList" ? "area" : modeOfPlacedObject(object);
}

function modeOfPlacedObject({ className, unitName, modelName = null }: ModeInput): EditMode {
  const name = className === "" ? unitName : className;
  if (name === RECYCLE_CLASS) {
    return "scene";
  }
  return modelName === null || ACTION_CLASS.test(name) || ACTION_CLASS.test(unitName) ? "action" : "scene";
}

/**
 * True for the skies and for what is only seen from far away. Some are several kilometres wide. From above, they would
 * hide the map, so they are pale and cannot
 * be clicked, unless the user asks to see them.
 */
export function isDistantView({ className, unitName }: Pick<SceneObject, "className" | "unitName">): boolean {
  return className === "DistantViewParts" || unitName.includes("DistantView");
}
