/**
 * The elements of a mod that are copies: of something of the game, or of a model that the author imported.
 */

import type { CapturedElement, CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { type ImportedModel, modelOfPlacement } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import type { AssetOfPlacement } from "./exportTypes.ts";
import type { PlacementsByKind } from "./placementKinds.ts";

/** A copy of something of the game. */
export interface GameCopy {
  readonly placement: ModPlacement;
  readonly asset: CatalogueAsset;
}

/** A copy of an imported model. */
export interface ModelCopy {
  readonly placement: ModPlacement;
  readonly model: ImportedModel;
}

export interface ModCopies {
  readonly game: readonly GameCopy[];
  readonly models: readonly ModelCopy[];
  /** How many copies are left out, because the mod no longer has what they are a copy of. */
  readonly missing: number;
}

export function copiesOfMod(document: ModDocument, placements: PlacementsByKind, assetOf: AssetOfPlacement): ModCopies {
  const game = placements.copy.flatMap((placement): GameCopy[] => {
    const asset = assetOf(placement);
    return asset === undefined ? [] : [{ placement, asset }];
  });
  const models = placements.model.flatMap((placement): ModelCopy[] => {
    const model = modelOfPlacement(document, placement);
    return model === null ? [] : [{ placement, model }];
  });
  return { game, models, missing: placements.copy.length + placements.model.length - game.length - models.length };
}

/** The elements of a copy: the first one, then the others of its group. */
export function ownElements(asset: CatalogueAsset): readonly CapturedElement[] {
  return [asset.element, ...asset.parts];
}

/** All that a copy places: its elements, then what they need when they were captured with it. */
export function copiedElements(asset: CatalogueAsset): readonly CapturedElement[] {
  return [...ownElements(asset), ...(asset.withDependencies ? asset.dependencies : [])];
}

/** The links of the game that a copy goes without, as the patch names them. Undefined when it keeps them all. */
export function leftOutLinks(asset: CatalogueAsset, element: CapturedElement): readonly string[] | undefined {
  const names = element === asset.element ? (asset.leftOutLinks ?? []) : [];
  return names.length === 0 ? undefined : names.map((name) => `Links.${name}`);
}
