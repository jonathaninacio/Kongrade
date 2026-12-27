/**
 * The catalogue of the window: its panel, and the cards of the user's 3D models.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { AssetCatalogue } from "../../viewer/catalogue/assetCatalogue.ts";
import { modelCardsOf } from "../../viewer/catalogue/blockCards.ts";
import { usedModelKeys } from "../../viewer/catalogue/models/modelsInMod.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { catalogueElement, statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import type { ModelAsset } from "./builtInCards.ts";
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
  cataloguePanel.show({ catalogue: modState.catalogue, used, models: modelCards(), builds: modState.builds });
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
