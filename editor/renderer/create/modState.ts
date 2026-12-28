/**
 * What Create shows now: the open mod, its selected elements, and what the user is doing to them.
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { BarrelPart } from "../../viewer/blocks/barrel/barrelBlock.ts";
import type { CameraAim } from "../../viewer/blocks/cameras/cameraAngles.ts";
import type { AimPart } from "../../viewer/blocks/cameras/cameraBlock.ts";
import type { CameraViewName } from "../../viewer/blocks/cameras/cameraViews.ts";
import type { IntroPart } from "../../viewer/blocks/cameras/movingCameras.ts";
import type { RecycleBoxName } from "../../viewer/blocks/recycleVoxel.ts";
import { type AssetCatalogue, EMPTY_CATALOGUE } from "../../viewer/catalogue/assetCatalogue.ts";
import type { Build } from "../../viewer/catalogue/builds/build.ts";
import type { CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import type { ModelsAndMod } from "../../viewer/catalogue/models/modelsInMod.ts";
import { type MyModels, NO_MODELS } from "../../viewer/catalogue/models/myModels.ts";
import { type EditHistory, startHistory } from "../../viewer/document/editHistory.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import type { Placeable } from "../catalogue/builtInCards.ts";
import type { InfoTab } from "../window/infoWindow.ts";

/**
 * The part of an element that the tools work on: a box of a RecycleVoxel, a part of a barrel, a camera or its point.
 */
export type CopyPart = RecycleBoxName | BarrelPart | { readonly view: CameraViewName; readonly part: AimPart };

/** The camera that the tools work on: the part of it, where it stands and where it looks. */
export interface CameraEdited {
  readonly view: CameraViewName;
  readonly part: AimPart;
  readonly aim: CameraAim;
}

/** The tabs of Create. "Dialogue" shows only while an NPC is selected. */
export type CreateInfoTab = InfoTab | "dialogue";

export interface ModState {
  /** The asset that a click in the view places. Null: a click places nothing. */
  armedAsset: Placeable | null;
  /** "Isolate" is on: only the selected elements are drawn. */
  isolatedCopies: ReadonlySet<string> | null;
  catalogue: AssetCatalogue;
  /** The characters of the category "NPCs" that are read so far, in the order of the list. */
  gameNpcs: readonly CatalogueAsset[];
  gameNpcsState: "unread" | "reading" | "read";
  /** The builds that the user keeps in the catalogue. */
  builds: readonly Build[];
  /** The 3D models that the user keeps in the catalogue. Only `changeMyModels.ts` and the history change them. */
  myModels: MyModels;
  /** The elements that Copy took, as they were then. They can be pasted in any mod. */
  copyClipboard: ModPlacement[];
  /** The assets of the elements in the clipboard. Another mod needs them too. */
  copyClipboardAssets: CatalogueAsset[];
  /** Where the mouse is over the view. Paste puts the elements there. Null: the mouse is not over the view. */
  viewPointer: MouseEvent | null;
  /** Null: no mod is open. */
  modDocument: ModDocument | null;
  /** Every palette of the game, by its name. They are read once, when they are first needed. */
  gamePalettes: VoxelMaterialPresets | null;
  gamePalettesRead: Promise<VoxelMaterialPresets> | null;
  baking: boolean;
  /** The button "Bake block" of the block in the Properties. Null: there is none. */
  bakeBlockButton: HTMLButtonElement | null;
  /** The id of the element selected last. Null: nothing is selected. */
  selectedCopy: string | null;
  /** The ids of all the selected elements. */
  copySelection: string[];
  /** The box of the selected RecycleVoxel that the tools work on. */
  editedBox: RecycleBoxName;
  /** The part of the selected intro camera that the tools work on. */
  editedIntroPart: IntroPart;
  /** What the tools move of the selected camera: the camera, or the point it looks at. */
  editedAimPart: AimPart;
  /** The part of the selected barrel that the tools work on. */
  editedBarrelPart: BarrelPart;
  createInfoTab: CreateInfoTab;
  /**
   * The target "A barrel" or "An element", pressed before one is chosen in its list. Null: the target of the barrel
   * itself.
   */
  barrelAimShown: { readonly id: string; readonly kind: "barrel" | "element" } | null;
  /** The moods of the levels. They are read once, when they are first needed. */
  environmentMoodsRead: Promise<readonly { readonly environment: string; readonly profiles: readonly string[] }[]> | null;
  editHistory: EditHistory<ModelsAndMod>;
  /** The material window is open. Its button "Apply" only tries a material, so it makes no step in the history. */
  tryingMaterial: boolean;
}

export const modState: ModState = {
  armedAsset: null,
  isolatedCopies: null,
  catalogue: EMPTY_CATALOGUE,
  gameNpcs: [],
  gameNpcsState: "unread",
  builds: [],
  myModels: NO_MODELS,
  copyClipboard: [],
  copyClipboardAssets: [],
  viewPointer: null,
  modDocument: null,
  gamePalettes: null,
  gamePalettesRead: null,
  baking: false,
  bakeBlockButton: null,
  selectedCopy: null,
  copySelection: [],
  editedBox: "source",
  editedIntroPart: "point",
  editedAimPart: "camera",
  editedBarrelPart: "barrel",
  createInfoTab: "list",
  barrelAimShown: null,
  environmentMoodsRead: null,
  editHistory: startHistory({ mine: NO_MODELS, document: null }),
  tryingMaterial: false,
};
