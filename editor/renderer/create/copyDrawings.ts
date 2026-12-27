/**
 * The drawing of an element of the mod that comes from the game: from a card, from an imported model, or a barrel.
 */

import type * as THREE from "three";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { isBarrel } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { barrelOf } from "../../viewer/blocks/barrel/barrelShot.ts";
import { isReturnCannon } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { isModelPlacement } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { chooseVoxelMaterial, materialInPaletteOf } from "../../viewer/materials/voxelMaterialChoice.ts";
import type { PieceSource } from "../scene/drawingFacts.ts";
import { shownSlotOf } from "../scene/pieceLooks.ts";
import { showCreatorScene } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { assetDrawings, buildAssetDrawing } from "./assetDrawings.ts";
import { barrelModel, returnCannonModel } from "./barrelModels.ts";
import { importedModelDrawing } from "./importedModelDrawings.ts";
import { assetOfPlacement } from "./modElements.ts";
import { CHOSEN_PALETTE_KEY } from "./modPalettes.ts";
import { withMaterials } from "./withMaterials.ts";

/** Null while the drawing is loading, or when there is nothing to draw. The mod is drawn again once it is there. */
export function drawingOfPlacement(placement: ModPlacement): THREE.Object3D | null {
  if (isModelPlacement(placement)) {
    return importedModelDrawing(placement);
  }
  const key = drawingKeyOf(placement);
  if (!assetDrawings.has(key)) {
    assetDrawings.set(key, null);
    void loadDrawing(key, placement);
  }
  const drawing = assetDrawings.get(key) ?? null;
  return drawing === null ? null : withChosenMaterials(drawing, placement);
}

/** The elements with the same key have the same drawing. */
function drawingKeyOf(placement: ModPlacement): string {
  return isAloneBarrel(placement) ? `${placement.assetKey}/alone` : (assetOfPlacement(placement)?.key ?? placement.assetKey);
}

function isAloneBarrel(placement: ModPlacement): boolean {
  return isBarrel(placement) && barrelOf(placement).alone === true;
}

async function loadDrawing(key: string, placement: ModPlacement): Promise<void> {
  try {
    assetDrawings.set(key, await buildDrawing(placement));
    // The list of elements waits for the drawing too, to say what kind of element it is.
    showCreatorScene();
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
}

async function buildDrawing(placement: ModPlacement): Promise<THREE.Object3D | null> {
  const asset = assetOfPlacement(placement);
  if (asset !== undefined) {
    return await buildAssetDrawing(asset);
  }
  if (isBarrel(placement)) {
    return await barrelModel(isAloneBarrel(placement));
  }
  return isReturnCannon(placement) ? await returnCannonModel() : null;
}

/** The same drawing when the user chose no material and no palette for the element. */
function withChosenMaterials(drawing: THREE.Object3D, placement: ModPlacement): THREE.Object3D {
  const { materials = {}, palette = null } = placement;
  if (palette === null && Object.keys(materials).length === 0) {
    return drawing;
  }
  return withMaterials(drawing, palette, (slot, palettes, { source }) => {
    const chosen = materials[slot];
    const isInPalette = palette !== null && palettes !== null;
    if (source === undefined || (chosen === undefined && !isInPalette)) {
      return null;
    }
    const shown = chosen ?? shownSlotOf(source.object, slot);
    return {
      slot: shown,
      gameMaterial: isInPalette
        ? materialInPalette(source, shown, palettes[palette] ?? {})
        : materialInPaletteOf(source.presets, source.object.fields, shown),
    };
  });
}

/** The material of the palette that the user chose. */
function materialInPalette({ presets }: PieceSource, slot: string, palette: VoxelMaterialPresets[string]): string | null {
  return chooseVoxelMaterial({ ...presets, [CHOSEN_PALETTE_KEY]: palette }, { MaterialPresetKeyName: CHOSEN_PALETTE_KEY }, slot);
}
