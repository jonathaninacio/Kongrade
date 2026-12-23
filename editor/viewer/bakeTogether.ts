/**
 * "Bake together": Write blocks of one material and one cell
 * size make ONE voxel piece of the mod. Their shapes join without a seam, the mod weighs far less than a 3D model
 * would, the game has one object instead of one per block, and a script uses them as one. Each block stays a block of
 * its own in Create (moved, turned, its form changed); "Bake apart" gives back one piece per block.
 *
 * The blocks baked together are a group whose copies are all marked `baked` (bakedGroups.ts reads them). What the piece
 * has once (its material, palette, cell size, priority, switches, "Not affected by rain") is shared: changed on one block,
 * it changes on all (`withBakedKept`, run after every change of the document, in the window and by the AI).
 *
 * Plain data, without dependencies on the window.
 */

import { solidBounds } from "../../core/voxel/solids.ts";
import { bakedGroupOf, bakedMembers, bakedNames } from "./bakedGroups.ts";
import { cellSizeOf, groupMembers, isVoxelSolid, modelsOf, modelWithPartMaterials, nextGroupName, voxelSolidOf, withGroupsTidied, type ImportedModel, type ModDocument, type ModPlacement } from "./modDocument.ts";
import { isScriptBlock, scriptOf, withScriptTargets } from "./scriptBlock.ts";
import { solidOfBlock, solidOfBlockSolid } from "./terrainPreview.ts";

/** The most blocks of one piece (the patcher takes 256 solids a piece, the cuts included: bnzon/parseBnzon.ts). */
export const BAKED_BLOCKS_MAX = 200;
/** The largest side of a piece in metres: the game's largest visibility box is 500 m (voxelPieceFiles.ts), less its margins. */
export const BAKED_SIDE_MAX = 480;
/** The most cells the piece's box may hold (each is measured on the player's computer). */
export const BAKED_CELLS_MAX = 16_000_000;

/** A material as a block takes it: a slot of a palette (null: the mod's own palette). */
export interface BlockMaterial {
  readonly slot: string;
  readonly palette: string | null;
}

/** Why blocks cannot be baked together, or grouped, or added to a group. */
export type BakeProblem =
  | { readonly kind: "tooFew" }
  | { readonly kind: "notWrite"; readonly label: string }
  | { readonly kind: "severalMaterials"; readonly label: string }
  | { readonly kind: "material"; readonly label: string; readonly own: BlockMaterial; readonly others: BlockMaterial; readonly count: number }
  | { readonly kind: "cellSize"; readonly label: string; readonly own: number; readonly others: number; readonly count: number }
  | { readonly kind: "tooMany"; readonly count: number }
  | { readonly kind: "tooFar" }
  | { readonly kind: "baked"; readonly name: string };

const RULE = "Only Write blocks with the same material and the same cell size can be baked together.";

/** A problem in words (the window's menu and status line, the AI's error). `materialName`: a material as the user knows it. */
export function bakeProblemText(problem: BakeProblem, materialName: (material: BlockMaterial) => string = ({ slot, palette }) => (palette === null ? slot : `${slot} of ${palette}`)): string {
  const others = (count: number, word: string): string => (count === 1 ? `the other ${word}` : `the others ${word}`);
  switch (problem.kind) {
    case "tooFew":
      return `${RULE} Choose two or more.`;
    case "notWrite":
      return `${RULE} ${problem.label} is not a Write block.`;
    case "severalMaterials":
      return `${RULE} ${problem.label} takes a model of several materials.`;
    case "material":
      return `${RULE} ${problem.label} is ${materialName(problem.own)}, ${others(problem.count, problem.count === 1 ? "is" : "are")} ${materialName(problem.others)}.`;
    case "cellSize":
      return `${RULE} ${problem.label} has cells of ${problem.own} m, ${others(problem.count, problem.count === 1 ? "has" : "have")} cells of ${problem.others} m.`;
    case "tooMany":
      return `At most ${BAKED_BLOCKS_MAX} blocks can be baked together: here ${problem.count}.`;
    case "tooFar":
      return `These blocks are too far apart to be one piece (${BAKED_SIDE_MAX} m at most on each side, less with small cells).`;
    case "baked":
      return `${problem.name} is baked together: bake it apart first.`;
  }
}

/** The material a Write block is made of; null: a model of several materials, or one that is gone. */
function materialOf(placement: ModPlacement, models: readonly ImportedModel[]): string | null {
  const solid = voxelSolidOf(placement);
  if (solid.form !== "model") {
    return solid.material;
  }
  const model = models.find((candidate) => candidate.id === solid.model);
  const materials = new Set(model === undefined ? [] : modelWithPartMaterials(model, solid.partMaterials).elements.map((element) => element.material));
  return materials.size === 1 ? [...materials][0]! : null;
}

/** The value most of `values` have (the first of them on a tie). */
function mostCommon(values: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

function isWrite(placement: ModPlacement): boolean {
  return isVoxelSolid(placement) && voxelSolidOf(placement).effect === "write";
}

/** What "Bake together" takes of a selection: the elements named, with the whole baked groups some of them are in. */
export function bakeSelection(document: ModDocument, ids: readonly string[]): ModPlacement[] {
  const chosen = new Set(ids);
  const joining = new Set(ids.flatMap((id) => bakedGroupOf(document.placements, id)?.name ?? []));
  return document.placements.filter((placement) => chosen.has(placement.id) || (placement.group !== undefined && joining.has(placement.group)));
}

/** Why the blocks (with the baked groups they are in) cannot be baked together, or null when they can. */
export function bakeProblem(document: ModDocument, ids: readonly string[]): BakeProblem | null {
  const blocks = bakeSelection(document, ids);
  if (blocks.length < 2) {
    return { kind: "tooFew" };
  }
  const other = blocks.find((block) => !isWrite(block));
  if (other !== undefined) {
    return { kind: "notWrite", label: other.label };
  }
  const models = modelsOf(document);
  const materials: BlockMaterial[] = [];
  for (const block of blocks) {
    const slot = materialOf(block, models);
    if (slot === null) {
      return { kind: "severalMaterials", label: block.label };
    }
    materials.push({ slot, palette: block.palette ?? null });
  }
  const keys = materials.map((material) => JSON.stringify(material));
  const most = mostCommon(keys);
  const odd = keys.findIndex((key) => key !== most);
  if (odd >= 0) {
    return { kind: "material", label: blocks[odd]!.label, own: materials[odd]!, others: materials[keys.indexOf(most)]!, count: blocks.length - 1 };
  }
  const cells = blocks.map((block) => String(cellSizeOf(block)));
  const mostCells = mostCommon(cells);
  const oddCells = cells.findIndex((cell) => cell !== mostCells);
  if (oddCells >= 0) {
    return { kind: "cellSize", label: blocks[oddCells]!.label, own: Number(cells[oddCells]), others: Number(mostCells), count: blocks.length - 1 };
  }
  if (blocks.length > BAKED_BLOCKS_MAX) {
    return { kind: "tooMany", count: blocks.length };
  }
  const boxes = blocks.flatMap((block) => solidOfBlock(block, [0, 0, 0], models) ?? []).map((solid) => solidBounds(solidOfBlockSolid(solid)));
  const sides = ([0, 1, 2] as const).map((axis) => Math.max(...boxes.map((box) => box.maximum[axis])) - Math.min(...boxes.map((box) => box.minimum[axis])));
  const cell = cellSizeOf(blocks[0]!);
  return Math.max(...sides) > BAKED_SIDE_MAX || sides.reduce((count, side) => count * Math.ceil(side / cell), 1) > BAKED_CELLS_MAX ? { kind: "tooFar" } : null;
}

/** Why the elements cannot make a new plain group: one of them is in a baked group, which would end. Null: they can. */
export function groupProblem(document: ModDocument, ids: readonly string[]): BakeProblem | null {
  const name = ids.flatMap((id) => bakedGroupOf(document.placements, id)?.name ?? [])[0];
  return name === undefined ? null : { kind: "baked", name };
}

/** Why the elements cannot join the group `name`: they are in another baked group, or it is baked and they do not fit in it. */
export function joinProblem(document: ModDocument, ids: readonly string[], name: string): BakeProblem | null {
  const joining = ids.filter((id) => document.placements.find((placement) => placement.id === id)?.group !== name);
  const problem = groupProblem(document, joining);
  const members = bakedMembers(document.placements, name);
  return problem ?? (members.length === 0 ? null : bakeProblem(document, [...members.map((member) => member.id), ...joining]));
}

/**
 * The document where the blocks (with the baked groups they are in) are baked together, or null when they cannot be
 * (`bakeProblem`). They keep the name of the group they were, when they were one whole group; else a new group's.
 */
export function withBakedTogether(document: ModDocument, ids: readonly string[]): { document: ModDocument; name: string; blocks: number } | null {
  if (bakeProblem(document, ids) !== null) {
    return null;
  }
  const blocks = bakeSelection(document, ids);
  const inside = new Set(blocks.map((block) => block.id));
  const whole = [...new Set(blocks.flatMap((block) => block.group ?? []))].filter((name) => {
    const members = groupMembers(document, name);
    return members.length > 0 && members.every((id) => inside.has(id));
  });
  const name = whole.length === 1 ? whole[0]! : nextGroupName(document);
  // What the piece has once: the first block's that has one, the switches of all.
  const priority = blocks.find((block) => block.priority !== undefined)?.priority;
  const notAffectedByRain = blocks.some((block) => block.notAffectedByRain === true);
  const switchLinks = Object.assign({}, ...[...blocks].reverse().map((block) => block.switchLinks ?? {})) as Record<string, string>;
  const baked = {
    ...document,
    placements: document.placements.map((placement): ModPlacement => {
      if (!inside.has(placement.id)) {
        return placement;
      }
      const { priority: _priority, switchLinks: _links, notAffectedByRain: _rain, ...rest } = placement;
      return { ...rest, group: name, baked: true, ...(notAffectedByRain ? { notAffectedByRain } : {}), ...(priority === undefined ? {} : { priority }), ...(Object.keys(switchLinks).length === 0 ? {} : { switchLinks }) };
    }),
  };
  return { document: withBakedKept(withGroupsTidied(baked)), name, blocks: blocks.length };
}

/** The document where a baked group's blocks are one piece each again; they stay a group. */
export function withBakedApart(document: ModDocument, name: string): ModDocument {
  return withoutBaked(document, name);
}

/** How many scripts use a baked group: once baked apart, they use its first block alone. */
export function scriptsUsing(document: ModDocument, name: string): number {
  const lead = bakedMembers(document.placements, name)[0]?.id;
  // A script that changes when the first block's id does uses it.
  return lead === undefined ? 0 : document.placements.filter((placement) => isScriptBlock(placement) && withScriptTargets(scriptOf(placement), new Map([[lead, ""]])) !== scriptOf(placement)).length;
}

function withoutBaked(document: ModDocument, name: string): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.group !== name || placement.baked === undefined) {
        return placement;
      }
      const { baked: _ended, ...block } = placement;
      return block;
    }),
  };
}

// ---------- kept after every change ----------

/** What a baked piece has once. */
interface PieceSettings {
  readonly material: string;
  readonly palette: string | undefined;
  readonly cellSize: number | undefined;
  readonly priority: number | undefined;
  readonly notAffectedByRain: true | undefined;
  readonly switchLinks: ModPlacement["switchLinks"];
}

function settingsOf(block: ModPlacement, models: readonly ImportedModel[]): PieceSettings | null {
  const material = materialOf(block, models);
  return material === null ? null : { material, palette: block.palette, cellSize: block.cellSize, priority: block.priority, notAffectedByRain: block.notAffectedByRain, switchLinks: block.switchLinks };
}

function sameSettings(a: PieceSettings, b: PieceSettings): boolean {
  return JSON.stringify([a.material, a.palette, a.cellSize, a.priority, a.notAffectedByRain, a.switchLinks]) === JSON.stringify([b.material, b.palette, b.cellSize, b.priority, b.notAffectedByRain, b.switchLinks]);
}

/** A block with a piece's settings (a model block: every element of its model in the piece's material). */
function withSettings(block: ModPlacement, settings: PieceSettings, models: readonly ImportedModel[]): ModPlacement {
  const own = settingsOf(block, models);
  if (own !== null && sameSettings(own, settings)) {
    return block;
  }
  const { palette: _palette, cellSize: _cellSize, priority: _priority, notAffectedByRain: _rain, switchLinks: _links, ...rest } = block;
  const { material, palette, cellSize, priority, notAffectedByRain, switchLinks } = settings;
  const solid = voxelSolidOf(block);
  const model = solid.form === "model" ? models.find((candidate) => candidate.id === solid.model) : undefined;
  return {
    ...rest,
    solid: model === undefined ? { ...solid, material } : { ...solid, partMaterials: model.elements.map(() => material) },
    ...(palette === undefined ? {} : { palette }),
    ...(cellSize === undefined ? {} : { cellSize }),
    ...(priority === undefined ? {} : { priority }),
    ...(notAffectedByRain === undefined ? {} : { notAffectedByRain }),
    ...(switchLinks === undefined ? {} : { switchLinks }),
  };
}

/** The settings of a baked piece after a change: each one that a block no longer shares with the piece as it was is the new one. */
function changedSettings(blocks: readonly ModPlacement[], before: ReadonlyMap<string, ModPlacement>, was: PieceSettings, models: readonly ImportedModel[]): PieceSettings {
  let next = was;
  for (const block of blocks) {
    const old = before.get(block.id);
    const solid = voxelSolidOf(block);
    const oldSolid = old === undefined ? undefined : voxelSolidOf(old);
    // Another form or model: the block keeps the piece's material.
    if (oldSolid !== undefined && oldSolid.form === solid.form && oldSolid.model === solid.model) {
      const model = solid.form === "model" ? models.find((candidate) => candidate.id === solid.model) : undefined;
      const materials = model === undefined ? [solid.material] : modelWithPartMaterials(model, solid.partMaterials).elements.map((element) => element.material);
      const chosen = materials.find((material) => material !== was.material);
      next = chosen === undefined ? next : { ...next, material: chosen };
    }
    next = {
      ...next,
      ...(block.palette === was.palette ? {} : { palette: block.palette }),
      ...(block.cellSize === was.cellSize ? {} : { cellSize: block.cellSize }),
      ...(block.priority === was.priority ? {} : { priority: block.priority }),
      ...(block.notAffectedByRain === was.notAffectedByRain ? {} : { notAffectedByRain: block.notAffectedByRain }),
      ...(JSON.stringify(block.switchLinks) === JSON.stringify(was.switchLinks) ? {} : { switchLinks: block.switchLinks }),
    };
  }
  return next;
}

/**
 * The document after a change, its baked groups kept whole: what the piece has once is shared by its blocks (`before`:
 * the document as it was, to know which value is the new one), a group that can no longer be one piece (a block that no
 * longer writes) is not baked any more, and the scripts name each piece by its first block (another when it was deleted).
 */
export function withBakedKept(document: ModDocument, before: ModDocument | null = null): ModDocument {
  let next = document;
  const old = new Map((before?.placements ?? []).map((placement) => [placement.id, placement]));
  const models = modelsOf(next);
  for (const name of new Set(next.placements.flatMap((placement) => (placement.baked === true ? [placement.group ?? ""] : [])))) {
    const members = bakedMembers(next.placements, name);
    if (members.length === 0 || !members.every(isWrite)) {
      next = withoutBaked(next, name);
      continue;
    }
    const settings = members.map((member) => settingsOf(member, models));
    const first = settings[0];
    if (first !== null && first !== undefined && settings.every((each) => each !== null && sameSettings(each, first))) {
      continue;
    }
    const known = members.map((member) => old.get(member.id)).find((member) => member?.baked === true);
    const was = known === undefined ? null : settingsOf(known, modelsOf(before ?? next));
    if (was === null) {
      next = withoutBaked(next, name);
      continue;
    }
    const shared = changedSettings(members, old, was, models);
    const inside = new Set(members.map((member) => member.id));
    next = { ...next, placements: next.placements.map((placement) => (inside.has(placement.id) ? withSettings(placement, shared, models) : placement)) };
  }
  return withScriptsOnLeads(next, before);
}

/** The document whose scripts name each baked piece by its first block, and a piece whose first block is gone by one left. */
function withScriptsOnLeads(document: ModDocument, before: ModDocument | null): ModDocument {
  const renamed = new Map<string, string>();
  const present = new Set(document.placements.map((placement) => placement.id));
  for (const name of before === null ? [] : bakedNames(before.placements)) {
    const [lead, ...others] = bakedMembers(before?.placements ?? [], name).map((member) => member.id);
    const left = others.find((id) => present.has(id));
    if (lead !== undefined && !present.has(lead) && left !== undefined) {
      renamed.set(lead, left);
    }
  }
  for (const name of bakedNames(document.placements)) {
    const [lead, ...others] = bakedMembers(document.placements, name).map((member) => member.id);
    for (const id of others) {
      renamed.set(id, lead!);
    }
  }
  // One deleted, then named by the first of those left.
  for (const [from, to] of renamed) {
    renamed.set(from, renamed.get(to) ?? to);
  }
  if (renamed.size === 0) {
    return document;
  }
  let changed = false;
  const placements = document.placements.map((placement) => {
    if (!isScriptBlock(placement) || placement.script === undefined) {
      return placement;
    }
    const script = withScriptTargets(placement.script, renamed);
    changed ||= script !== placement.script;
    return script === placement.script ? placement : { ...placement, script };
  });
  return changed ? { ...document, placements } : document;
}
