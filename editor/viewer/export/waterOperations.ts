/**
 * The Water blocks: each one is a swim zone of the game, with a water surface of the game laid on top of it.
 */

import { copyOfGameObject } from "../../../core/bnzon/writtenCopies.ts";
import type { WrittenCopyObject } from "../../../core/bnzon/writtenOperations.ts";
import type { WrittenFields } from "../../../core/bnzon/writtenValues.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import { type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import { type WaterLook, waterOf, type WaterType } from "../blocks/waterBlock.ts";
import type { CapturedElement } from "../catalogue/capturedAsset.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { rotateFields, scaleFields } from "./writtenPlaces.ts";

/**
 * Whether an element of the game is itself a piece made of water: a floating ball, for example. The export copies it
 * whole.
 */
export function isWaterVoxelPiece(element: Pick<CapturedElement, "className">): boolean {
  return /^WaterVoxel\w*MapParts$/.test(element.className);
}

/** The swim zone of the game that a Water block copies, for each type of water. */
export const WATER_ZONES: Readonly<Record<WaterType, { readonly map: string; readonly id: string }>> = {
  normal: { map: "IceTutorialStage", id: "f983a2e8-3988-4dfb-9164-0166e31cbddb" },
  poison: { map: "RushBossStage", id: "e917e86c-0199-49b8-8a88-eb0e95b36acb" },
  icy: { map: "ShovelSnowStage", id: "2c56589e-51d6-4763-8d6c-94ea814c1dc6" },
};

/** A water surface of the game. */
interface WaterSurface {
  readonly map: string;
  readonly id: string;
  readonly unit: string;
  /** How wide and how deep its model is, in metres. */
  readonly size: readonly [number, number];
  /** The middle of its top. It is not always the origin of the model. */
  readonly top: Vector3;
  /** How far its model goes down under its top, in metres. 0 when it is flat. */
  readonly height: number;
  /** The files that the map must load for it. */
  readonly preload: readonly string[];
}

/** The water surface that a Water block copies, for each look. */
export const WATER_SURFACES: Readonly<Record<WaterLook, WaterSurface>> = {
  melt: {
    map: "MeltLevelStage",
    id: "51ffc376-c6e6-4c07-a242-6e7ff0f20f5e",
    unit: "MeltLevelWaterSurface03",
    size: [29.4, 30.8],
    top: [0, 0, 0],
    height: 0,
    preload: ["Pack/Actor/MeltLevelWaterSurface03.pack", "Model/MeltLevelWaterSurface03.MeltLevelWaterSurface03.bfres", "Voxel/VoxelMaterial/Water005.vmat"],
  },
  iceTutorial: {
    map: "IceTutorialStage",
    id: "3584e75a-c205-40d9-b15f-911de57ce285",
    unit: "IceLevelTutorialWaterSurface00",
    size: [19.2, 59.2],
    top: [0, 0, 0],
    height: 0,
    preload: ["Pack/Actor/IceLevelTutorialWaterSurface00.pack", "Model/IceLevelTutorialWaterSurface00.IceLevelTutorialWaterSurface00.bfres"],
  },
  iceTrial: {
    map: "IceTrialStage",
    id: "1e648e15-3d52-4bb1-aa1c-88beb426a16a",
    unit: "IceTrialWaterSurface00",
    size: [57.6, 200],
    top: [0, 0, 0],
    height: 0,
    preload: ["Pack/Actor/IceTrialWaterSurface00.pack", "Model/IceTrialWaterSurface00.IceTrialWaterSurface00.bfres", "Voxel/VoxelMaterial/Water005.vmat"],
  },
  lake: {
    map: "LakeLevelStage",
    id: "018a567e-9098-437e-9a4c-5d1360f465aa",
    unit: "LakeLevelWaterSurface03",
    size: [55, 55],
    top: [0, -2.5, -36],
    height: 0,
    preload: ["Voxel/VoxelMaterial/Water005.vmat", "Pack/Actor/LakeLevelWaterSurface03.pack", "Model/LakeLevelWaterSurface03.LakeLevelWaterSurface03.bfres"],
  },
  forestPoison: {
    map: "ForestLevelStage",
    id: "b9bfe61b-4ef7-485e-a6ba-2a8cce6b311c",
    unit: "ForestLevelBioWaterSurface00",
    size: [9000, 9000],
    top: [0, 0.1, 0],
    // It has rock under its water.
    height: 10.1,
    preload: [
      "Voxel/VoxelMaterial/BaseRock002.vmat",
      "Voxel/VoxelMaterial/Poison000.vmat",
      "Pack/Actor/ForestLevelBioWaterSurface00.pack",
      "Model/ForestLevelBioWaterSurface00.ForestLevelBioWaterSurface00.bfres",
      "Pack/Actor/ForestLevelModel27.pack",
      "Model/ForestLevelModel27.ForestLevelModel27.bfres",
    ],
  },
};

/** The two copies that a Water block is made of. Water stays flat, so only the turn around the vertical counts. */
export function waterBlock(draft: PatchDraft, block: ModPlacement): WrittenCopyObject[] {
  const { type, look } = waterOf(block);
  const zone = WATER_ZONES[type];
  const surface = WATER_SURFACES[look];
  const stretch = surfaceStretch(surface, block);
  const flat = rotateFields([0, block.rotation[1], 0]);
  const fieldsOf = (what: string, scale: Vector3): WrittenFields => ({ Links: {}, comment: `MOD: ${block.label} (${what})`, ...flat, ...scaleFields(scale) });
  draft.needsLoaded(surface.preload);
  return [
    copyOfGameObject(
      { map: zone.map, scenario: 1, list: "AreaList", id: zone.id },
      draft.toMap,
      `${block.id}/water-zone`,
      draft.point(block.position),
      fieldsOf(`swim zone, ${type}`, block.scale),
    ),
    copyOfGameObject(
      { map: surface.map, scenario: 1, list: "ObjectList", id: surface.id },
      draft.toMap,
      `${block.id}/water-surface`,
      draft.point(surfacePlace(surface, stretch, block)),
      fieldsOf(`water surface ${surface.unit}`, stretch),
    ),
  ];
}

/** Stretches a surface to the size of its block. A surface with a height never goes lower than the block. */
function surfaceStretch({ size, height }: WaterSurface, { scale }: ModPlacement): Vector3 {
  const [width, depth] = size;
  const flattened = height > 0 ? Math.min(1, (AREA_METRES * scale[1]) / height) : 1;
  return [(AREA_METRES * scale[0]) / width, flattened, (AREA_METRES * scale[2]) / depth];
}

/** The place that puts the middle of the top of a surface on the middle of the top of its block. */
function surfacePlace({ top }: WaterSurface, stretch: Vector3, { position, rotation, scale }: ModPlacement): Vector3 {
  const [right, up, ahead] = vectorFrom((axis) => top[axis] * stretch[axis]);
  const angle = rotation[1] * DEGREES;
  const [x, y, z] = position;
  return [
    x - (right * Math.cos(angle) + ahead * Math.sin(angle)),
    y + (AREA_METRES / 2) * scale[1] - up,
    z - (ahead * Math.cos(angle) - right * Math.sin(angle)),
  ];
}
