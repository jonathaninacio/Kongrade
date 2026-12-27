/**
 * The palettes that a mod's materials are taken from: those of the game, and those of the map it plays in.
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { CustomRain } from "../../viewer/blocks/customRain.ts";
import type { CapturedElement, CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { paletteSceneOf, scenePaletteCount } from "../../viewer/materials/scenePalettes.ts";
import { api } from "../window/viewerApi.ts";
import { assetOfPlacement, copyObjectOf } from "./modElements.ts";
import { modState } from "./modState.ts";

/**
 * For each card, by its key: the palettes of the map it was captured in. A palette key gives the name of the palette.
 */
export const assetPaletteKeysOf = new Map<string, Readonly<Record<string, string>>>();

export function readGamePalettes(): Promise<VoxelMaterialPresets> {
  modState.gamePalettesRead ??= api.voxelPalettes().then((palettes) => {
    modState.gamePalettes = palettes;
    return palettes;
  });
  return modState.gamePalettesRead;
}

/**
 * Shows something that needs the palettes of the game. While they are being read, it is shown without them (null). It
 * is shown a second time once they are there.
 */
export function showWithPalettes(show: (palettes: VoxelMaterialPresets | null) => void): void {
  show(modState.gamePalettes);
  if (modState.gamePalettes === null) {
    // Without the game's files, it stays as it is.
    void readGamePalettes().then(show, () => undefined);
  }
}

/** The palette that gives its materials to an element of a card, in the map where it was captured. */
export function ownPaletteOf(asset: CatalogueAsset, element: CapturedElement = asset.element): string | undefined {
  const key = element.fields["MaterialPresetKeyName"];
  return assetPaletteKeysOf.get(asset.key)?.[typeof key === "string" && key !== "" ? key : "Default"];
}

/** The key given to the palette that the user chose for an element. No key of the game has a "$". */
export const CHOSEN_PALETTE_KEY = "$chosen";

/** The palette of a rain's material: the one it was chosen in, or else the palette of the mod's first piece. */
export function customRainPalette(rain: CustomRain): string | null {
  return rain.palette ?? modPiecePalette();
}

/** The palette of the first piece copied into the mod. Rains and Write blocks show their material in it. */
export function modPiecePalette(): string | null {
  for (const placement of modState.modDocument?.placements ?? []) {
    const asset = assetOfPlacement(placement);
    if (asset !== undefined && asset.element.list === "VoxelObjList" && copyObjectOf(placement)?.pieceGeometry != null) {
      return placement.palette ?? ownPaletteOf(asset) ?? null;
    }
  }
  return null;
}

/** The palettes that a scene of the game uses, by "map/scenario". Each scene is read once. */
const scenePalettesRead = new Map<string, Promise<readonly string[]>>();

export function modScenePalettes(document: ModDocument): Promise<readonly string[]> {
  const { stage, scenario } = paletteSceneOf(document);
  const key = `${stage}/${scenario}`;
  let read = scenePalettesRead.get(key);
  if (read === undefined) {
    read = api.scenePalettes(stage, scenario).then((keys) => [...new Set(Object.values(keys))]);
    scenePalettesRead.set(key, read);
  }
  return read;
}

/** How many palettes the scene would use if the element `id` took `palette`. */
export function paletteCountWith(document: ModDocument, scene: readonly string[], id: string, palette: string): number {
  return scenePaletteCount(document, scene, id, palette, { assetOf: assetOfPlacement, ownPaletteOf });
}
