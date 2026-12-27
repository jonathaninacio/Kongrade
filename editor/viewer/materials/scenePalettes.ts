/**
 * Counts the palettes that the scene of a mod would hold. The game stops while it loads a scene that has too many
 * (`PALETTE_LIMIT`).
 */

import { isWriteBlock } from "../blocks/voxelSolid.ts";
import type { CapturedElement, CatalogueAsset } from "../catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";

/** A map of the game, in one of its scenarios. */
export interface GameScene {
  readonly stage: string;
  readonly scenario: number;
}

/**
 * A sublayer joins the scene of the floor above it, which the player chooses when the mod is installed. The race level
 * counts for it: Kongrade tests the sublayers there.
 */
const SCENE_OF_SUBLAYERS: GameScene = { stage: "RaceLevelStage", scenario: 3 };

/** The scene of the game that the mod is added to. */
export function paletteSceneOf(document: ModDocument): GameScene {
  return document.kind === "gameLayer" ? { stage: document.stage, scenario: document.scenario } : SCENE_OF_SUBLAYERS;
}

/** Finds the palette of the pieces of ground of a mod. */
export interface PaletteFinder {
  /** The card that an element is a copy of. Undefined for a block that the editor makes. */
  assetOf(placement: ModPlacement): CatalogueAsset | undefined;
  /** The palette that an element of a card had in its map. */
  ownPaletteOf(asset: CatalogueAsset, element: CapturedElement): string | undefined;
}

/**
 * How many palettes the scene would hold if the element `id` took `palette`. `scene` has the palettes that the map
 * already uses.
 */
export function scenePaletteCount(document: ModDocument, scene: readonly string[], id: string, palette: string, finder: PaletteFinder): number {
  const others = document.placements.filter((placement) => placement.id !== id).flatMap((placement) => palettesOf(placement, finder));
  return new Set([...scene, palette, ...others]).size;
}

function palettesOf(placement: ModPlacement, finder: PaletteFinder): string[] {
  if (isWriteBlock(placement)) {
    return placement.palette === undefined ? [] : [placement.palette];
  }
  const asset = finder.assetOf(placement);
  if (asset === undefined) {
    return [];
  }
  const pieces = [asset.element, ...asset.parts].filter(({ list }) => list === "VoxelObjList");
  return pieces.flatMap((piece) => placement.palette ?? finder.ownPaletteOf(asset, piece) ?? []);
}
