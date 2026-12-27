/**
 * "Bake together" makes one piece from several Write blocks, and "Bake apart" makes one piece from each block again.
 *
 * The shapes of the blocks join without a seam, the mod is lighter, and a script uses the whole piece at once. In
 * Create, the user still moves and changes each block. The blocks are a group, and each of them has `baked`
 * (`bakedGroups.ts`).
 */

import { groupMembers, nextGroupName, withGroupsTidied } from "../document/groups.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withEachPlacement } from "../document/placementList.ts";
import { usesElement } from "../scripts/renameTargets.ts";
import { isScriptBlock, scriptOf } from "../scripts/scriptBlock.ts";
import { bakedMembers } from "./bakedGroups.ts";
import { bakeProblem, bakeSelection } from "./bakeProblems.ts";
import { withBakedKept } from "./keepBaked.ts";

export interface BakedMod {
  readonly document: ModDocument;
  /** The name of the group. */
  readonly name: string;
  /** How many blocks it has. */
  readonly blocks: number;
}

/** Null when the blocks cannot be baked together (`bakeProblems.ts`). */
export function withBakedTogether(document: ModDocument, ids: readonly string[]): BakedMod | null {
  if (bakeProblem(document, ids) !== null) {
    return null;
  }
  const blocks = bakeSelection(document, ids);
  const name = groupNameFor(document, blocks);
  const shared = settingsOfPiece(blocks);
  const baked = withEachPlacement(document, (placement) => (blocks.includes(placement) ? { ...placement, ...shared, group: name, baked: true } : placement));
  return { document: withBakedKept(withGroupsTidied(baked)), name, blocks: blocks.length };
}

/** When one whole group is baked, it keeps its name. Otherwise the piece gets a new one. */
function groupNameFor(document: ModDocument, blocks: readonly ModPlacement[]): string {
  const ids = new Set(blocks.map(({ id }) => id));
  const isWhole = (name: string): boolean => {
    const members = groupMembers(document, name);
    return members.length > 0 && members.every((id) => ids.has(id));
  };
  const [name, ...others] = [...new Set(blocks.flatMap(({ group }) => group ?? []))].filter(isWhole);
  return name === undefined || others.length > 0 ? nextGroupName(document) : name;
}

/** The settings that a piece has only once. Each one comes from the first block that has it. */
function settingsOfPiece(blocks: readonly ModPlacement[]): Pick<ModPlacement, "priority" | "notAffectedByRain" | "switchLinks"> {
  const switchLinks: Record<string, string> = Object.fromEntries(blocks.toReversed().flatMap((block) => Object.entries(block.switchLinks ?? {})));
  return {
    priority: blocks.find(({ priority }) => priority !== undefined)?.priority,
    notAffectedByRain: blocks.some(({ notAffectedByRain }) => notAffectedByRain === true) ? true : undefined,
    switchLinks: Object.keys(switchLinks).length === 0 ? undefined : switchLinks,
  };
}

/** How many scripts use the piece of a baked group. After "Bake apart", they only use its first block. */
export function scriptsUsing({ placements }: ModDocument, name: string): number {
  const [first] = bakedMembers(placements, name);
  return first === undefined ? 0 : placements.filter((placement) => isScriptBlock(placement) && usesElement(scriptOf(placement), first.id)).length;
}
