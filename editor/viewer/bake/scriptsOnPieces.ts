/**
 * Keeps the scripts on the baked pieces. A script uses a piece by the id of its first block. The first block changes
 * when the user deletes it, or when he bakes more blocks with the piece.
 */

import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withScriptTargets } from "../scripts/renameTargets.ts";
import { isScriptBlock } from "../scripts/scriptBlock.ts";
import { bakedLeads, bakedMembers, bakedNames } from "./bakedGroups.ts";

/** `before` is the mod before the change. When no script changes, the mod is the same object. */
export function withScriptsOnPieces(document: ModDocument, before: ModDocument | null): ModDocument {
  const newIds = newIdsOf(document, before);
  if (newIds.size === 0) {
    return document;
  }
  const placements = document.placements.map((placement) => withScriptOnPieces(placement, newIds));
  return placements.every((placement, index) => placement === document.placements[index]) ? document : { ...document, placements };
}

function withScriptOnPieces(placement: ModPlacement, newIds: ReadonlyMap<string, string>): ModPlacement {
  if (!isScriptBlock(placement) || placement.script === undefined) {
    return placement;
  }
  const script = withScriptTargets(placement.script, newIds);
  return script === placement.script ? placement : { ...placement, script };
}

/** The new id of a target, by its old one. */
function newIdsOf(document: ModDocument, before: ModDocument | null): Map<string, string> {
  const leads = bakedLeads(document.placements);
  const newIds = new Map([...leads].filter(([id, lead]) => id !== lead));
  for (const [deleted, left] of deletedLeads(document, before?.placements ?? [])) {
    if (!newIds.has(deleted)) {
      newIds.set(deleted, leads.get(left) ?? left);
    }
  }
  return newIds;
}

/** The first blocks that were deleted, each with a block of its piece that is still in the mod. */
function deletedLeads({ placements }: ModDocument, before: readonly ModPlacement[]): (readonly [string, string])[] {
  const present = new Set(placements.map(({ id }) => id));
  return bakedNames(before).flatMap((name) => {
    const [lead, ...others] = bakedMembers(before, name).map(({ id }) => id);
    const left = others.find((id) => present.has(id));
    return lead === undefined || left === undefined || present.has(lead) ? [] : [[lead, left] as const];
  });
}
