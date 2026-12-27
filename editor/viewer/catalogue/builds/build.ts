/**
 * A build: a group of elements that the user kept in the catalogue ("My builds"), to place it again in any mod.
 *
 * A build holds all that its elements need: the captured assets, the imported models and the switches.
 */

import type { ImportedModel } from "../../document/importedModel.ts";
import type { ModPlacement, ModSwitch } from "../../document/modDocument.ts";
import type { AssetPicture, CatalogueAsset } from "../capturedAsset.ts";

export interface Build {
  /** Tells a build from the other cards. */
  readonly build: true;
  readonly key: string;
  /** The name of the group. Its copies are groups that have this name. */
  readonly name: string;
  /** The elements, at the places they had in their mod. */
  readonly placements: readonly ModPlacement[];
  readonly switches: readonly ModSwitch[];
  readonly models: readonly ImportedModel[];
  /** The captured assets that the elements are copies of, by key. */
  readonly assets: Readonly<Record<string, CatalogueAsset>>;
  readonly picture: AssetPicture | null;
  /** The date and the time, in the ISO format. */
  readonly addedAt: string;
}

/** True when its blocks are baked together, in one piece. */
export function isBakedBuild({ placements }: Build): boolean {
  return placements.every(({ baked }) => baked === true);
}

export function withoutBuild(builds: readonly Build[], key: string): readonly Build[] {
  return builds.filter((build) => build.key !== key);
}
