/**
 * What View shows now: the open map, the mod shown over it, and the selected elements.
 */

import * as THREE from "three";
import type { GameWorld } from "../../../core/game/gameWorldTypes.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { ModDetails, PatchSummary } from "../../viewer/api/modFileTypes.ts";
import type { SceneData, SceneObject, SceneSwitch } from "../../viewer/gameMap/mapTypes.ts";
import type { Sublayer } from "../../viewer/gameMap/sublayers.ts";
import { BarrelLook } from "../scene/barrelDrawing.ts";
import { RecycleLook } from "../scene/recycleDrawing.ts";

/** What the three buttons of View show. A choice loads nothing until the user clicks Load. */
export interface ViewChoice {
  readonly stage: string;
  /** The key of the world, such as "Lake". A map that is not a world has its own name here. */
  readonly key: string;
  readonly scenario: number;
  readonly sublayer: number | null;
}

export interface MapState {
  /** The planes that cut the view to the heights of the loaded sublayer. */
  viewClipping: THREE.Plane[];
  /** The materials of each piece of the open map. */
  materialPresets: VoxelMaterialPresets;
  current: SceneData | null;
  objectsById: Map<string, SceneObject>;
  switchesById: Map<string, SceneSwitch>;
  openMod: PatchSummary | null;
  selected: SceneObject | null;
  /** All the selected elements. The Properties show `selected`, the last one. */
  selection: SceneObject[];
  loadNumber: number;
  /** The map that the slice was placed in. */
  slicedStage: string | null;
  /** The outline needs an object of its own. A marker has none, so an invisible box takes its place. */
  selectedMarker: { readonly markers: THREE.InstancedMesh; readonly index: number; readonly proxy: THREE.Mesh } | null;
  /** The look of the shots of the game's barrels. It is made again with each map. */
  gameShotLook: BarrelLook | null;
  /** The look of the game's RecycleVoxel boxes. It is made again with each map. */
  recycleLook: RecycleLook | null;
  recyclePairCount: number;
  /** The details of the open mod as the user edits them. Null: they are the ones of its file. */
  modEdits: ModDetails | null;
  /** "Isolate" is on: only the selected elements are drawn. */
  isolated: ReadonlySet<SceneObject> | null;
  /** The game's map open without a mod. Null: there is none. */
  openGameMap: { readonly key: string; readonly stage: string; readonly scenario: number } | null;
  /** The worlds of the game. They are read when the list of the maps first opens. */
  worlds: GameWorld[];
  /** The sublayers of the open map, and the one that is loaded alone. Null: all of them are loaded. */
  sublayers: Sublayer[];
  chosenSublayer: number | null;
  viewChoice: ViewChoice | null;
  /** The sublayers of the chosen map and scenario. The map is not loaded yet. */
  choiceSublayers: Sublayer[];
}

export const mapState: MapState = {
  viewClipping: [],
  materialPresets: {},
  current: null,
  objectsById: new Map(),
  switchesById: new Map(),
  openMod: null,
  selected: null,
  selection: [],
  loadNumber: 0,
  slicedStage: null,
  selectedMarker: null,
  gameShotLook: null,
  recycleLook: null,
  recyclePairCount: 0,
  modEdits: null,
  isolated: null,
  openGameMap: null,
  worlds: [],
  sublayers: [],
  chosenSublayer: null,
  viewChoice: null,
  choiceSublayers: [],
};
