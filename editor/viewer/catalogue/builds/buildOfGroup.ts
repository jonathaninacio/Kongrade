/**
 * Makes a build of a group of the mod.
 */

import { TUNNEL_IN_KEY, TUNNEL_OUT_KEY } from "../../blocks/blockKeys.ts";
import { groupMembers } from "../../document/groups.ts";
import { modelsOf } from "../../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { copiedPlacements } from "../../document/pastePlacements.ts";
import type { Build } from "./build.ts";
import { modelIdsOf, switchIdsOf, withNewIds } from "./buildLinks.ts";

/** A build needs a group, so it has two elements at least. */
export const BUILD_ELEMENTS_MIN = 2;

/**
 * The build has no picture yet. Null when the group has fewer than two elements to keep, or when there is no such
 * group.
 */
export function buildOfGroup(document: ModDocument, group: string, addedAt: string): Build | null {
  const kept = keptPlacements(document, group);
  if (kept.length < BUILD_ELEMENTS_MIN) {
    return null;
  }
  const usedModels = new Set(kept.flatMap(modelIdsOf));
  const usedSwitches = new Set(kept.flatMap(switchIdsOf));
  const usedAssets = new Set(kept.map(({ assetKey }) => assetKey));
  const models = modelsOf(document).filter(({ id }) => usedModels.has(id));
  const switches = document.switches.filter(({ id }) => usedSwitches.has(id));
  // The ids stay the same here. Only what the elements say of the elements left out goes away.
  const ids = { placements: sameIds(kept), switches: sameIds(switches), models: sameIds(models) };
  return {
    build: true,
    key: `build:${addedAt}`,
    name: group,
    placements: kept.map((placement) => ({ ...withNewIds(placement, ids), pinned: false })),
    switches,
    models,
    assets: Object.fromEntries(Object.entries(document.assets ?? {}).filter(([key]) => usedAssets.has(key))),
    picture: null,
    addedAt,
  };
}

/** The elements of the group that a build can keep. A mod has only one of each tunnel, so a build has none. */
function keptPlacements(document: ModDocument, group: string): ModPlacement[] {
  return copiedPlacements(document, groupMembers(document, group)).filter(({ assetKey }) => assetKey !== TUNNEL_IN_KEY && assetKey !== TUNNEL_OUT_KEY);
}

function sameIds(things: readonly { readonly id: string }[]): ReadonlyMap<string, string> {
  return new Map(things.map(({ id }) => [id, id]));
}
