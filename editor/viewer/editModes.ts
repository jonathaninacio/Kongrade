/**
 * The edit modes of the editor, and the mode each element of a map belongs to. In a mode, only its elements can be
 * clicked; the others are drawn see-through or hidden.
 *
 *   - scene:  what the game draws: the final terrain (the precomputed terrain, the terrain pieces the game creates, the
 *             terrain that shapes make when the game reads them) and the objects that have a model;
 *   - source: what makes the terrain: the shapes that add or dig matter, the terrain tools that sprinkle or change
 *             materials or guide the mesh, the eraser pieces, and the pieces already in a precomputed terrain. In a map
 *             whose terrain is precomputed, the game reads none of them (`ignoredByGame`): they can be looked at, not
 *             changed; in a map built at load, they make its terrain and can be changed;
 *   - area:   the invisible volumes that give their inside an effect in the game (the "AreaList": water, death, camera,
 *             music…), and the wet zones of the voxel list (whether the game bakes them is not known yet);
 *   - action: what makes things happen and the technical objects: switches and their logic, watchers, intro cameras,
 *             effects, lights, mission points, and the objects without a model (start points, generators…).
 *
 * Plain functions on plain data, used by the main process and by the window.
 */

import type { SceneObject } from "./sceneData.ts";

export type EditMode = "scene" | "source" | "area" | "action";
export const EDIT_MODES: readonly EditMode[] = ["scene", "source", "area", "action"];

/** What the editor is for right now: the environment menu's list (editor/renderer/environmentMenu.ts). */
export const ENVIRONMENTS = ["view", "create", "script", "export", "import"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

/** Classes of the "action" mode: logic, cameras, effects, lights, sounds and other invisible directors. */
const ACTION_CLASS =
  /^(Switch(And|Or)|StageSwitch|SyncSwitchDirector|AllDeadWatcher|.*Watcher$|.*Director$|.*Camera$|EffectObj|Demo|Timer|MissionPoint|RandomPutSelector|.*LightActor$|PlacementLightAttenuator|LightShaft|SuccessSePlay|PadRumble|SubRouteObj|SoundObj|AtmosScatter|GraphicsEnvChange)/;

/** The tools of the voxel list that stay in the area mode: the wet zones. */
const AREA_TERRAIN_TOOL = /WetArea/;

type ModeInput = Pick<SceneObject, "list" | "className" | "unitName" | "pieceGeometry"> &
  Partial<Pick<SceneObject, "piecePrimitive" | "ignoredByGame" | "isEraser" | "modelName">>;

/**
 * A sky or a distant view: scenery made to be seen from below or from far (in Wild, the clouds of floor
 * 1's ceiling, 7.9 km wide, and the distant mesas, class DistantViewParts). Seen from above in the
 * editor, they hide the map: they are dithered and cannot be clicked unless the "Sky and distant view" toggle is on.
 */
export function isDistantView(object: Pick<SceneObject, "className" | "unitName">): boolean {
  return object.className === "DistantViewParts" || object.unitName.includes("DistantView");
}

export function editModeOf(object: ModeInput): EditMode {
  if (object.ignoredByGame === true) {
    return "source";
  }
  if (object.pieceGeometry !== null) {
    // An eraser piece digs into the pieces it overlaps: a tool, not drawn itself.
    return object.isEraser === true ? "source" : "scene";
  }
  // A piece the game shapes itself (a cube, a cylinder): drawn by the game.
  if (object.piecePrimitive !== undefined && object.piecePrimitive !== null) {
    return "scene";
  }
  if (object.list === "VoxelObjList") {
    return AREA_TERRAIN_TOOL.test(object.className) ? "area" : "source";
  }
  if (object.list === "AreaList") {
    return "area";
  }
  const name = object.className !== "" ? object.className : object.unitName;
  // Its two boxes are drawn without a model (editor/renderer/recycleDrawing.ts); it shows in the source mode too.
  if (name === "RecycleVoxel") {
    return "scene";
  }
  if (ACTION_CLASS.test(name) || ACTION_CLASS.test(object.unitName)) {
    return "action";
  }
  return object.modelName !== undefined && object.modelName !== null ? "scene" : "action";
}

/**
 * What a terrain tool of the voxel list does (the elements of the VoxelObjList that are not pieces): add matter, dig it,
 * sprinkle a material on surfaces ("rainfall"), turn a material into another, wet the terrain, or a hint for the mesh.
 */
export type TerrainToolRole = "add" | "dig" | "rain" | "paint" | "wet" | "hint";

export function terrainToolRole(object: Pick<SceneObject, "className" | "fields">): TerrainToolRole {
  const editMode = object.fields["VoxelEditMode"];
  if (editMode === "Write") {
    return "add";
  }
  if (editMode === "Erase" || editMode === "Dig") {
    return "dig";
  }
  if (object.className.includes("Rainfall")) {
    return "rain";
  }
  if (object.className.includes("MaterialChange")) {
    return "paint";
  }
  return object.className.includes("Wet") ? "wet" : "hint";
}

export type ShapeKind = "cube" | "sphere" | "cylinder";

/**
 * How to draw an element that has a simple shape instead of a mesh (boxes, and the terrain's write and erase shapes):
 * a unit shape (`size` across, centered) that the element's scale stretches, then moves so that its origin is where
 * the model puts it.
 */
export interface SimpleShape {
  readonly kind: ShapeKind;
  /** The size of the unit shape on each axis before the element's scale. */
  readonly size: number;
  /** Where the element's position is on the shape: its center, the middle of its bottom, or of its top. */
  readonly origin: "center" | "bottom" | "top";
}

function kindOf(name: string): ShapeKind {
  if (/Sphere|Octahedron/.test(name)) {
    return "sphere";
  }
  return /Cylinder|Cone|Prism/.test(name) ? "cylinder" : "cube";
}

/**
 * The simple shape of an element, or null when it is drawn otherwise (a mesh, or a marker).
 *   - "Area…" models (boxes, and terrain areas such as material changes): 10 units across per unit of scale, with the
 *     origin given by the model's name ("…Center", "…Bottom", "…Top"); checked in game for AreaCubeCenter.
 *   - Terrain shapes with an "SdfType" (SphereWrite, CubeErase…): the scale is taken as the half size, as for a radius
 *     (not checked in game yet).
 */
export function simpleShapeOf(object: Pick<SceneObject, "list" | "pieceGeometry" | "fields">): SimpleShape | null {
  if (object.pieceGeometry !== null) {
    return null;
  }
  const sdfType = object.fields["SdfType"];
  if (typeof sdfType === "string") {
    return { kind: kindOf(sdfType), size: 2, origin: "center" };
  }
  const model = object.fields["ModelName"];
  if (typeof model === "string" && model.startsWith("Area")) {
    const origin = model.includes("Center") ? "center" : model.includes("Top") ? "top" : "bottom";
    return { kind: kindOf(model), size: 10, origin };
  }
  return object.list === "AreaList" ? { kind: "cube", size: 10, origin: "bottom" } : null;
}
