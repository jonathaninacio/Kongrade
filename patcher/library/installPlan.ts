/**
 * The mods that "Install" applies, in their order: the mandatory one, then the ones of the list.
 */

import type { ModToApply } from "../../core/bnzon/applyPatches.ts";
import { SUBLAYER_MAP } from "../../core/bnzon/patchTypes.ts";
import { isRiskyPatch } from "../../core/bnzon/riskyPatch.ts";
import { isNoStack } from "../../core/bnzon/sublayer/floorAbove.ts";
import type { ModatoryMod } from "./modatoryMod.ts";
import { noExitRefusal, noStackRefusal, riskyRefusal } from "./refusals.ts";

/** A mod to install. */
export interface InstallItem extends ModToApply {
  readonly id: string;
  readonly version: string | null;
  readonly sha256: string;
}

export interface PlanParts {
  /** The mods of the list. The ones of the same map follow each other. */
  readonly mods: readonly InstallItem[];
  /** Null when the user leaves it out. */
  readonly modatory: ModatoryMod | null;
  readonly riskyMode: boolean;
}

/** Stops when a mod cannot be installed, and says why. */
export function installPlan({ mods, modatory, riskyMode }: PlanParts): InstallItem[] {
  if (modatory === null) {
    requireNoSublayer(mods);
  }
  // A risky mod can be in the list from before, when the risky mode was on.
  const refused = riskyMode ? undefined : mods.find(({ patch }) => isRiskyPatch(patch));
  if (refused !== undefined) {
    throw new Error(riskyRefusal(refused.name));
  }
  if (modatory === null) {
    return [...mods];
  }
  requireStack(mods, modatory.patch.map);
  return [installItem(modatory), ...mods];
}

export function installItem({ patch, assets, sha256 }: Pick<ModatoryMod, "patch" | "assets" | "sha256">): InstallItem {
  return { id: patch.idNamespace, name: patch.name, version: patch.version, sha256, patch, assets };
}

/** Without the mandatory mod, no tunnel leads to a sublayer. */
function requireNoSublayer(mods: readonly InstallItem[]): void {
  const sublayer = mods.find(({ patch }) => patch.map === SUBLAYER_MAP);
  if (sublayer !== undefined) {
    throw new Error(noExitRefusal(sublayer.name));
  }
}

/** DK cannot go under a mod that has no tunnel OUT. So on this map, no sublayer can come after it. */
function requireStack(mods: readonly InstallItem[], map: string): void {
  const last = mods.findIndex(({ patch }) => patch.map === map && isNoStack(patch));
  const under = last === -1 ? undefined : mods.slice(last + 1).find(({ patch }) => patch.kind === "sublayer");
  if (under !== undefined) {
    throw new Error(noStackRefusal(under.name, mods[last]?.name ?? ""));
  }
}
