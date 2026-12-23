/**
 * What a mod changes, said before it is added to the list: its new layers, the maps of the game it
 * changes, what it holds, and the versions it was made for. Plain functions on a patch: nothing is applied.
 */

import { SUBLAYER_MAP, type BnzonPatch } from "../core/bnzon/bnzonTypes.ts";
import type { ModSummary } from "./patcherTypes.ts";

/** A recomp's version without its build ("0.5.1+44ba6b1" → "0.5.1"): two builds of one version are the same for a mod. */
export function plainVersion(version: string): string {
  return version.split("+")[0] ?? version;
}

/** `under`: the game map whose chain a sublayer mod goes in. `yours`: the versions installed (null: not known). */
export function summaryOf(patch: BnzonPatch, under: string, yours: ModSummary["yours"]): ModSummary {
  const count = (kind: BnzonPatch["operations"][number]["operation"]): number => patch.operations.filter(({ operation }) => operation === kind).length;
  const changed = new Set<string>();
  if (patch.kind === "map") {
    changed.add(patch.map);
  }
  for (const operation of patch.operations) {
    const map = operation.operation === "copyObject" ? operation.toMap : "map" in operation ? operation.map : SUBLAYER_MAP;
    if (map !== SUBLAYER_MAP) {
      changed.add(map);
    }
  }
  return {
    name: patch.name,
    author: patch.author,
    version: patch.version,
    layers: patch.kind === "sublayer" ? patch.layerCount : 0,
    under,
    changedMaps: [...changed].sort(),
    changesGameData: patch.operations.some(({ operation }) => operation === "setDataValue" || operation === "appendDataEntry"),
    land: count("addVoxelPiece") + count("bakeVoxelShapes"),
    objects: count("copyObject") + count("addObject"),
    bananas: count("addBanana"),
    characters: count("addTalkingNpc"),
    madeFor: { game: patch.gameVersion, recomp: plainVersion(patch.recompVersion) },
    yours: { game: yours.game, recomp: yours.recomp === null ? null : plainVersion(yours.recomp) },
  };
}
