/**
 * The catalogue of the window: its panel, and the cards of the user's 3D models.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { AssetCatalogue } from "../../viewer/catalogue/assetCatalogue.ts";
import { modelCardsOf, offeredCards } from "../../viewer/catalogue/blockCards.ts";
import { usedModelKeys } from "../../viewer/catalogue/models/modelsInMod.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { catalogueElement, statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { BUILT_IN_ASSETS, type BuiltInAsset, type ModelAsset } from "./builtInCards.ts";
import { CataloguePanel } from "./cataloguePanel.ts";

export const catalogueButton = makeElement("button");
export const cataloguePanel = new CataloguePanel(catalogueElement, catalogueButton);

/** Saves the catalogue after a change, then shows it. */
export async function keepCatalogue(changed: AssetCatalogue): Promise<void> {
  try {
    modState.catalogue = await api.saveCatalogue(changed);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
  showCatalogue();
}

export function showCatalogue(): void {
  const mod = modState.modDocument;
  const used = new Set(mod === null ? [] : [...mod.placements.map(({ assetKey }) => assetKey), ...usedModelKeys(mod)]);
  cataloguePanel.show({ catalogue: modState.catalogue, used, blocks: offeredBlocks(), models: modelCards(), builds: modState.builds });
}

/** The cards of "Essentials" for the open mod. */
export function offeredBlocks(): BuiltInAsset[] {
  return offeredCards(BUILT_IN_ASSETS, modState.modDocument, userSettings.riskyMode);
}

/** The cards of "My models". */
export function modelCards(): ModelAsset[] {
  return modelCardsOf(modState.myModels.models, modState.modDocument).map((card) => ({
    ...card,
    detail: text.builtIns.model(card.model.elements.length, card.model.cellSize),
    iconName: "voxel",
    origin: text.builtIns.modelOrigin,
  }));
}
