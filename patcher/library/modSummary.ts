/**
 * What a mod changes. The user reads it before the mod is added to the list.
 */

import type { BnzonOperation } from "../../core/bnzon/bnzonTypes.ts";
import { type BnzonPatch, SUBLAYER_MAP } from "../../core/bnzon/patchTypes.ts";
import { isOneOf } from "../../core/lists.ts";
import type { ModSummary } from "../patcherTypes.ts";

type OperationName = BnzonOperation["operation"];

/** `under` is the map of the game that is above the mod. `yours` are the versions of this computer. */
export function summaryOf(patch: BnzonPatch, under: string, yours: ModSummary["yours"]): ModSummary {
  const { name, author, version, kind, layerCount, gameVersion, recompVersion } = patch;
  const count = (...names: OperationName[]): number => patch.operations.filter(({ operation }) => isOneOf(names, operation)).length;
  return {
    name,
    author,
    version,
    layers: kind === "sublayer" ? layerCount : 0,
    under,
    changedMaps: changedMapsOf(patch),
    changesGameData: count("setDataValue", "appendDataEntry") > 0,
    land: count("addVoxelPiece", "bakeVoxelShapes"),
    objects: count("copyObject", "addObject"),
    bananas: count("addBanana"),
    characters: count("addTalkingNpc"),
    madeFor: { game: gameVersion, recomp: withoutBuild(recompVersion) },
    yours: { game: yours.game, recomp: yours.recomp === null ? null : withoutBuild(yours.recomp) },
  };
}

/** The maps of the game that the mod changes, by name. */
function changedMapsOf({ kind, map, operations }: BnzonPatch): string[] {
  const maps = new Set([...(kind === "map" ? [map] : []), ...operations.map(changedMapOf)]);
  return [...maps].filter((name) => name !== SUBLAYER_MAP).sort();
}

function changedMapOf(operation: BnzonOperation): string {
  if (operation.operation === "copyObject") {
    return operation.toMap;
  }
  return "map" in operation ? operation.map : SUBLAYER_MAP;
}

/**
 * The version "0.5.1+44ba6b1" of the recomp is the version 0.5.1. What comes after "+" makes no difference for a mod.
 */
function withoutBuild(version: string): string {
  return version.split("+")[0] ?? version;
}
