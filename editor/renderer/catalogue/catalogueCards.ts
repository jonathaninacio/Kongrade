/**
 * The catalogue of the window: its panel, and the cards that the open mod gives it.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { AssetCatalogue } from "../../viewer/catalogue/assetCatalogue.ts";
import { modelKey, modelsOf } from "../../viewer/document/importedModel.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { catalogueElement, statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import type { BuiltInAsset } from "./builtInCards.ts";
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
  const used = new Set(modState.modDocument?.placements.map(({ assetKey }) => assetKey) ?? []);
  cataloguePanel.show({ catalogue: modState.catalogue, used, models: modelCards(), builds: modState.builds });
}

/** A card for each 3D model that the user imported in the mod. */
export function modelCards(): BuiltInAsset[] {
  const models = modState.modDocument === null ? [] : modelsOf(modState.modDocument);
  return models.map((model) => ({
    builtIn: true,
    key: modelKey(model.id),
    name: model.name,
    detail: text.builtIns.imported(model.elements.length, model.cellSize),
    iconName: "voxel",
    origin: text.builtIns.importedHere,
  }));
}
