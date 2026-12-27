/**
 * Bakes Write blocks together for the AI, or apart, and keeps the rains away from some elements.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import { bakedGroupOf, bakedMembers, withBakedApart } from "../bake/bakedGroups.ts";
import { bakeProblem, refuseProblem } from "../bake/bakeProblems.ts";
import { scriptsUsing, withBakedTogether } from "../bake/bakeTogether.ts";
import { isVoxelSolid, isWriteBlock } from "../blocks/voxelSolid.ts";
import { groupMembers, groupOfSelection } from "../document/groups.ts";
import { modelOfPlacement } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withNotAffectedByRain } from "../document/placementSettings.ts";
import { type ChangedGroup, elementOf, groupOf, idsOf } from "./elements.ts";

/** The mod with some Write blocks that make one piece of ground. The AI gives their `ids`, or their `group`. */
export function withBlocksBaked(document: ModDocument, { ids, group }: JsonObject): ChangedGroup {
  if ((ids === undefined) === (group === undefined)) {
    throw new Error("Give either ids, the ids of Write blocks, or group, the name of a group.");
  }
  const chosen = group === undefined ? idsOf(document, ids) : groupMembers(document, groupOf(document, group));
  const whole = groupOfSelection(document, chosen);
  if (whole !== null && bakedMembers(document.placements, whole).length > 0) {
    throw new Error(`These blocks are already baked together (${whole}).`);
  }
  refuseProblem(bakeProblem(document, chosen));
  const made = withBakedTogether(document, chosen);
  if (made === null) {
    throw new Error("These blocks cannot be baked together.");
  }
  return { document: made.document, name: made.name, members: groupMembers(made.document, made.name) };
}

/**
 * The mod with the blocks of a group baked one by one again. They stay a group. `scripts`: how many scripts used the
 * piece. They now use its first block only.
 */
export function withBlocksApart(document: ModDocument, group: JsonValue | undefined): ChangedGroup & { readonly scripts: number } {
  const name = groupOf(document, group);
  if (bakedMembers(document.placements, name).length === 0) {
    throw new Error(`${name} is not baked together.`);
  }
  return { document: withBakedApart(document, name), name, members: groupMembers(document, name), scripts: scriptsUsing(document, name) };
}

/**
 * The mod with some elements that the rains do not change, or that they change again. A block that is baked with others
 * brings the whole piece. `isPiece` says if an element is a copy of a piece of ground of the game.
 */
export function withRainChoice(
  document: ModDocument,
  { ids, notAffected }: JsonObject,
  isPiece: (placement: ModPlacement) => boolean,
): { readonly document: ModDocument; readonly changed: readonly string[] } {
  const isDry = readYesOrNo(notAffected, "notAffected");
  const changed = new Set<string>();
  for (const id of idsOf(document, ids)) {
    const placement = elementOf(document, id);
    if (!takesRain(document, placement, isPiece)) {
      throw new Error(`${placement.label} (${id}) takes no rain. Only Write blocks, copies of voxel pieces and copies of 3D models made in Voxelize do.`);
    }
    for (const member of bakedGroupOf(document.placements, id)?.members ?? [placement]) {
      changed.add(member.id);
    }
  }
  return { document: [...changed].reduce((next, id) => withNotAffectedByRain(next, id, isDry), document), changed: [...changed] };
}

function takesRain(document: ModDocument, placement: ModPlacement, isPiece: (placement: ModPlacement) => boolean): boolean {
  return isVoxelSolid(placement) ? isWriteBlock(placement) : modelOfPlacement(document, placement) !== null || isPiece(placement);
}
