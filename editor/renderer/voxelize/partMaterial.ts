/**
 * The material of a part of the open model: which one it is in the game, and how the user chooses another one.
 */

import { type MyModels, withWorkedPartMaterial, workedModel } from "../../viewer/catalogue/models/myModels.ts";
import type { ImportedModelElement } from "../../viewer/document/importedModel.ts";
import { type PaletteMaterial, paletteOfParts } from "../../viewer/document/modelMaterials.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { modPiecePalette, modScenePalettes } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { tryMaterials } from "../properties/materialButton.ts";
import { type VoxelizeState, words } from "./pageState.ts";

/** The palette of a part, and the material of the game that its slot has there. */
export interface PartMaterial {
  readonly palette: string | null;
  /** Null while the palettes of the game are being read, and for a slot that its palette does not have. */
  readonly gameMaterial: string | null;
}

/** The palette of a model when no mod is open, or when the game cannot say which palettes its map has. */
const FALLBACK_PALETTE = "Default";

/** The palette of a new model: the one of the open mod's ground, or else the first one of its map. */
export async function usualPalette(): Promise<string> {
  return modPiecePalette() ?? (await palettesOfMap())[0] ?? FALLBACK_PALETTE;
}

/** The palettes of the map that the open mod plays in. None without a mod. */
async function palettesOfMap(): Promise<readonly string[]> {
  return modState.modDocument === null ? [] : await modScenePalettes(modState.modDocument).catch(() => []);
}

/** The materials of all the parts of a model. They come from one palette, as in the game. */
export function partMaterials(parts: readonly ImportedModelElement[]): PartMaterial[] {
  const palette = paletteOfParts(parts) ?? modPiecePalette();
  const { gamePalettes } = modState;
  return parts.map(({ material }) => ({
    palette,
    gameMaterial: gamePalettes === null || palette === null ? null : materialOfSlot(gamePalettes, palette, material),
  }));
}

/** Opens the window of the materials. A material that is tried shows at once on the model. */
export async function choosePartMaterial(page: VoxelizeState, id: string, index: number): Promise<void> {
  const scenePalettes = await palettesOfMap();
  const mine = page.parts.mine();
  const model = workedModel(mine, id);
  const part = (model?.draft ?? model?.voxels)?.elements[index];
  if (model === null || part === undefined) {
    return;
  }
  const withChoice = (choice: PaletteMaterial): MyModels => {
    // The window of the materials read the palettes, so they are there.
    const { mine: changed, lost } = withWorkedPartMaterial(mine, model, index, choice, modState.gamePalettes ?? {});
    const after = workedModel(changed, id);
    const parts = (after?.draft ?? after?.voxels)?.elements;
    if (parts !== undefined && lost.length > 0) {
      page.notices.set(parts, words.otherWorld(lost));
    }
    return changed;
  };
  const asked = {
    slot: part.material,
    chosenSlot: part.material,
    palette: part.palette ?? modPiecePalette() ?? scenePalettes[0] ?? FALLBACK_PALETTE,
    scenePalettes,
    // The palette of a model only shows its materials: the scene keeps those of its pieces.
    paletteCountWith: () => scenePalettes.length,
  };
  await tryMaterials(asked, {
    tryIt: (tried) => page.parts.tryModels(withChoice(tried)),
    giveUp: () => page.parts.tryModels(mine),
    keep: (choice) => page.parts.changeModels(withChoice(choice)),
  });
}
