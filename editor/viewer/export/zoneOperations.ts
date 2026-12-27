/**
 * The invisible areas of a mod: no fog, Trigger areas, Death zones and Survive zones, and the Recycle voxel pairs. Each
 * one is a copy of an area of the game.
 */

import { FOG_BALL_HEIGHT, FOG_BALL_WIDTH, FOG_ZONE } from "../../../core/bnzon/sublayerShared.ts";
import { copyOfGameObject } from "../../../core/bnzon/writtenCopies.ts";
import type { WrittenCopyObject } from "../../../core/bnzon/writtenOperations.ts";
import { mapVector, type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import { dangerZoneSeed, dangerZoneSize, DEATH_AREA_MODEL, isSurviveZone, SURVIVE_CHANGES } from "../blocks/dangerZone.ts";
import { isRecyclePair } from "../blocks/recycleVoxel.ts";
import { TRIGGER_AREA_MODEL, triggerAreaSeed, triggerAreaSize } from "../blocks/triggerArea.ts";
import { worldResetOf } from "../mood/worldMood.ts";
import type { PatchDraft } from "./patchDraft.ts";
import type { CompiledScripts } from "./scripts/scriptDraft.ts";
import { rotateFields, roundedPoint, scaleFields } from "./writtenPlaces.ts";

/** The pair of the game that a Recycle voxel pair is copied from. Its box B is in the link `RECYCLE_TARGET_LINK`. */
export const RECYCLE_VOXEL_MODEL = {
  map: "BranchLevelStage",
  scenario: 1,
  list: "ObjectList",
  id: "c2bb3aac-368b-479f-a401-b051d771c114",
  preload: ["Pack/Actor/RecycleVoxel.pack", "Model/RecyclingVoxelMaterial00.RecyclingVoxelMaterial00.bfres"],
} as const;
const RECYCLE_TARGET_LINK = "Links.RecycleTarget.0";

/** The areas without height fog of the World mood blocks. */
export function noFogZones(draft: PatchDraft): WrittenCopyObject[] {
  const blocks = draft.placements.worldMood.filter((block) => worldResetOf(block).fog);
  return blocks.map((block) =>
    copyOfGameObject(FOG_ZONE, draft.toMap, `${block.id}/default-environment`, draft.point(block.position), {
      comment: `MOD: ${block.label} (no height fog inside)`,
      ...rotateFields(block.rotation),
      ...scaleFields(fogBallAround(block.scale)),
    }),
  );
}

/** The size of a ball that holds a whole box. The game takes the fog away in a ball, not in a box. */
function fogBallAround([x, y, z]: Vector3): Vector3 {
  return [x * FOG_BALL_WIDTH, y * FOG_BALL_HEIGHT, z * FOG_BALL_WIDTH];
}

/** The Trigger areas that a script waits for. The others would do nothing. */
export function triggerAreas(draft: PatchDraft, links: CompiledScripts["links"]): WrittenCopyObject[] {
  const awaited = draft.placements.triggerArea.filter((area) => links.has(triggerAreaSeed(area)));
  return awaited.map((area) =>
    copyOfGameObject(TRIGGER_AREA_MODEL, draft.toMap, triggerAreaSeed(area), draft.point(area.position), {
      comment: `MOD: ${area.label}`,
      ...rotateFields(area.rotation),
      ...scaleFields(mapVector(triggerAreaSize(area.scale), (side) => side / TRIGGER_AREA_MODEL.metres)),
    }),
  );
}

/** The Death zones and the Survive zones. */
export function dangerZones(draft: PatchDraft): WrittenCopyObject[] {
  return draft.placements.dangerZone.map((zone) =>
    copyOfGameObject(DEATH_AREA_MODEL, draft.toMap, dangerZoneSeed(zone), draft.point(zone.position), {
      comment: `MOD: ${zone.label}`,
      ...(isSurviveZone(zone) ? SURVIVE_CHANGES : {}),
      ...rotateFields(zone.rotation),
      ...scaleFields(mapVector(dangerZoneSize(zone.scale), (side) => side / DEATH_AREA_MODEL.metres)),
    }),
  );
}

/** The Recycle voxel pairs. The game has box B at an offset from box A, with a turn of its own. */
export function recyclePairs(draft: PatchDraft): WrittenCopyObject[] {
  const pairs = draft.placements.recyclePair.filter(isRecyclePair);
  if (pairs.length > 0) {
    draft.needsLoaded(RECYCLE_VOXEL_MODEL.preload);
  }
  return pairs.map(({ id, label, position, rotation, scale, target }) => ({
    ...copyOfGameObject(RECYCLE_VOXEL_MODEL, draft.toMap, `${id}/recycle-voxel`, draft.point(position), {
      comment: `MOD: ${label} (box A)`,
      ...rotateFields(rotation),
      ...scaleFields(scale),
      ...rotateFields(target.rotation, RECYCLE_TARGET_LINK),
      // The two boxes always have the same size (recycleVoxel.ts `recycleBox`).
      ...scaleFields(scale, RECYCLE_TARGET_LINK),
    }),
    linkedOffsets: { [RECYCLE_TARGET_LINK]: roundedPoint(vectorFrom((axis) => target.position[axis] - position[axis])) },
  }));
}
