/**
 * Why some blocks cannot be baked together, or cannot be in the same group.
 *
 * A baked piece has one material and one size of cells, so all its blocks must have the same ones. It must also be
 * small enough for the game and for the computer of the player.
 */

import { boxAroundBoxes } from "../../../core/geometry/box.ts";
import { stepBetween } from "../../../core/geometry/vector3.ts";
import { solidBounds } from "../../../core/voxel/solids/solidDistance.ts";
import { cellSizeOf } from "../blocks/pieceCells.ts";
import { isWriteBlock } from "../blocks/voxelSolid.ts";
import { type ImportedModel, modelsOf } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { placementWithId } from "../document/placementList.ts";
import { bakedGroupOf, bakedMembers } from "./bakedGroups.ts";
import { onlyMaterialOf } from "./blockMaterials.ts";
import { solidOfBlock, solidOfBlockSolid } from "./blockSolids.ts";

/** The most blocks of a piece. A patch can have 256 solids in a piece, and the Erase and Dig blocks count too. */
export const BAKED_BLOCKS_MAX = 200;
/**
 * The longest side of a piece, in metres. The game draws nothing that is larger than 500 m, and the piece needs a
 * margin.
 */
const BAKED_SIDE_MAX = 480;
/** The most cells in the box of a piece. The patcher computes each of them on the computer of the player. */
const BAKED_CELLS_MAX = 16_000_000;

/** A material of a palette. Null: the palette of the mod. */
export interface BlockMaterial {
  readonly slot: string;
  readonly palette: string | null;
}

/** A block that is not like most of the others. */
interface OddBlock<Value> {
  readonly label: string;
  readonly own: Value;
  readonly others: Value;
  /** How many other blocks there are. */
  readonly count: number;
}

export type BakeProblem =
  | { readonly kind: "tooFew" }
  | { readonly kind: "notWrite"; readonly label: string }
  | { readonly kind: "severalMaterials"; readonly label: string }
  | ({ readonly kind: "material" } & OddBlock<BlockMaterial>)
  | ({ readonly kind: "cellSize" } & OddBlock<number>)
  | { readonly kind: "tooMany"; readonly count: number }
  | { readonly kind: "tooFar" }
  /** `name` is a baked group. It would not be baked any more. */
  | { readonly kind: "baked"; readonly name: string };

const RULE = "Only Write blocks with the same material and the same cell size can be baked together.";

/** The sentence that the user and the AI read. `materialName` gives the name of a material that the user knows. */
export function bakeProblemText(problem: BakeProblem, materialName: (material: BlockMaterial) => string = slotOfPalette): string {
  switch (problem.kind) {
    case "tooFew":
      return `${RULE} Choose two or more.`;
    case "notWrite":
      return `${RULE} ${problem.label} is not a Write block.`;
    case "severalMaterials":
      return `${RULE} ${problem.label} takes a model of several materials.`;
    case "material":
      return `${RULE} ${problem.label} is ${materialName(problem.own)}, ${theOthers(problem, "is", "are")} ${materialName(problem.others)}.`;
    case "cellSize":
      return `${RULE} ${problem.label} has cells of ${problem.own} m, ${theOthers(problem, "has", "have")} cells of ${problem.others} m.`;
    case "tooMany":
      return `At most ${BAKED_BLOCKS_MAX} blocks can be baked together: here ${problem.count}.`;
    case "tooFar":
      return `These blocks are too far apart to be one piece (${BAKED_SIDE_MAX} m at most on each side, less with small cells).`;
    case "baked":
      return `${problem.name} is baked together: bake it apart first.`;
  }
}

/** Stops with the sentence of the problem, if there is one. */
export function refuseProblem(problem: BakeProblem | null): void {
  if (problem !== null) {
    throw new Error(bakeProblemText(problem));
  }
}

function slotOfPalette({ slot, palette }: BlockMaterial): string {
  return palette === null ? slot : `${slot} of ${palette}`;
}

function theOthers({ count }: { readonly count: number }, one: string, several: string): string {
  return count === 1 ? `the other ${one}` : `the others ${several}`;
}

/** What "Bake together" takes: the elements that the user selected, and all the blocks of their baked groups. */
export function bakeSelection({ placements }: ModDocument, ids: readonly string[]): ModPlacement[] {
  const groups = new Set(ids.flatMap((id) => bakedGroupOf(placements, id)?.name ?? []));
  return placements.filter(({ id, group }) => ids.includes(id) || (group !== undefined && groups.has(group)));
}

/** Null when the blocks can be baked together. */
export function bakeProblem(document: ModDocument, ids: readonly string[]): BakeProblem | null {
  const blocks = bakeSelection(document, ids);
  const models = modelsOf(document);
  if (blocks.length < 2) {
    return { kind: "tooFew" };
  }
  const other = blocks.find((block) => !isWriteBlock(block));
  if (other !== undefined) {
    return { kind: "notWrite", label: other.label };
  }
  return materialProblem(blocks, models) ?? cellSizeProblem(blocks) ?? sizeProblem(blocks, models);
}

function materialProblem(blocks: readonly ModPlacement[], models: readonly ImportedModel[]): BakeProblem | null {
  const mixed = blocks.find((block) => onlyMaterialOf(block, models) === null);
  if (mixed !== undefined) {
    return { kind: "severalMaterials", label: mixed.label };
  }
  const odd = oddBlock(blocks, blocks.map((block): BlockMaterial => ({ slot: onlyMaterialOf(block, models) ?? "", palette: block.palette ?? null })));
  return odd === null ? null : { kind: "material", ...odd };
}

function cellSizeProblem(blocks: readonly ModPlacement[]): BakeProblem | null {
  const odd = oddBlock(blocks, blocks.map(cellSizeOf));
  return odd === null ? null : { kind: "cellSize", ...odd };
}

/** The first block whose value is not the value of most of them. Null when they all have the same one. */
function oddBlock<Value>(blocks: readonly ModPlacement[], values: readonly Value[]): OddBlock<Value> | null {
  const keys = values.map((value) => JSON.stringify(value));
  const common = mostCommon(keys);
  const index = keys.findIndex((key) => key !== common);
  const [block, own, others] = [blocks[index], values[index], values[keys.indexOf(common)]];
  return block === undefined || own === undefined || others === undefined ? null : { label: block.label, own, others, count: blocks.length - 1 };
}

/** The first one when several are as common. */
function mostCommon(keys: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const key of keys) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const highest = Math.max(...counts.values());
  return [...counts.keys()].find((key) => counts.get(key) === highest) ?? "";
}

function sizeProblem(blocks: readonly ModPlacement[], models: readonly ImportedModel[]): BakeProblem | null {
  if (blocks.length > BAKED_BLOCKS_MAX) {
    return { kind: "tooMany", count: blocks.length };
  }
  const solids = blocks.flatMap((block) => solidOfBlock(block, [0, 0, 0], models) ?? []);
  const { low, high } = boxAroundBoxes(solids.map((solid) => solidBounds(solidOfBlockSolid(solid))));
  const sides = stepBetween(low, high);
  const cellSize = Math.min(...blocks.map(cellSizeOf));
  const cells = sides.reduce((count, side) => count * Math.ceil(side / cellSize), 1);
  return Math.max(...sides) > BAKED_SIDE_MAX || cells > BAKED_CELLS_MAX ? { kind: "tooFar" } : null;
}

/** Why the elements cannot make a new group: a baked group would lose some of its blocks. Null when they can. */
export function groupProblem({ placements }: ModDocument, ids: readonly string[]): BakeProblem | null {
  const [name] = ids.flatMap((id) => bakedGroupOf(placements, id)?.name ?? []);
  return name === undefined ? null : { kind: "baked", name };
}

/** Why the elements cannot go into a group. Null when they can. */
export function joinProblem(document: ModDocument, ids: readonly string[], name: string): BakeProblem | null {
  const newOnes = ids.filter((id) => placementWithId(document, id)?.group !== name);
  const members = bakedMembers(document.placements, name).map(({ id }) => id);
  return groupProblem(document, newOnes) ?? (members.length === 0 ? null : bakeProblem(document, [...members, ...newOnes]));
}
