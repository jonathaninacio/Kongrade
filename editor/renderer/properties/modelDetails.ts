/**
 * The properties of an imported 3D model.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { type ImportedModel, modelOfPlacement, modelsOf, withModel } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { modPiecePalette } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { setEnvironment } from "../window/actions.ts";
import { createDetails } from "../window/pageElements.ts";
import { importPage } from "../window/pages.ts";
import { factList, mutedText, placeFacts } from "./controls.ts";
import { chooseMaterial, materialRow } from "./materialButton.ts";
import { rainChoice } from "./rainChoice.ts";

export function showModelPlacementDetails(placement: ModPlacement): void {
  const words = text.importPage;
  const model = modState.modDocument === null ? null : modelOfPlacement(modState.modDocument, placement);
  if (model === null) {
    createDetails.append(mutedText(words.missingModel));
    return;
  }
  const edit = makeElement("button", words.editInImport);
  edit.addEventListener("click", () => {
    setEnvironment("import");
    importPage.edit(model.id);
  });
  createDetails.append(
    mutedText(words.copyHelp),
    factList([[words.copyModel, model.name], [words.copyCell, text.cellKind(model.cellSize)], ...placeFacts(placement)]),
    makeElement("h3", text.createInfo.pieceMaterials),
    ...modelMaterials(placement, model),
    rainChoice(placement),
    edit,
  );
}

/** One material for each part of the model. It belongs to the model, so every element that uses the model takes it. */
function modelMaterials(placement: ModPlacement, model: ImportedModel): HTMLElement[] {
  // The game reads all the materials of a piece in one palette. The export chooses the same one.
  const palette = placement.palette ?? model.elements.find((part) => part.palette !== null)?.palette ?? modPiecePalette();
  return model.elements.flatMap(({ name, material }, index) =>
    materialRow(name, text.importPage.copyMaterialHelp, { slot: material, palette }, () => void chooseModelMaterial(model.id, index)),
  );
}

function chooseModelMaterial(modelId: string, index: number): Promise<void> {
  return chooseMaterial((mod, scenePalettes) => {
    const model = modelsOf(mod).find((candidate) => candidate.id === modelId);
    const part = model?.elements[index];
    if (model === undefined || part === undefined) {
      return null;
    }
    return {
      slot: part.material,
      chosenSlot: part.material,
      palette: part.palette ?? modPiecePalette() ?? scenePalettes[0] ?? null,
      // The palette of a model only shows its materials: the scene keeps those of its pieces.
      paletteCountWith: () => scenePalettes.length,
      withChoice: ({ slot, palette }) => {
        const elements = model.elements.map((each, at) => (at === index ? { ...each, material: slot, palette } : each));
        return withModel(mod, { ...model, elements }).document;
      },
    };
  });
}
