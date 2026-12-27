/**
 * The panel of a model that is made of voxels: what they are, and their materials.
 */

import { shownNumber } from "../../../core/formats/numbers.ts";
import { withDraftAgain } from "../../viewer/catalogue/models/myModels.ts";
import type { ImportedModel } from "../../viewer/document/importedModel.ts";
import { factList } from "../properties/controls.ts";
import { measuredParts } from "./modelMeasures.ts";
import { changeModels, type VoxelizeState, words } from "./pageState.ts";
import { help, iconAndText, notice, panelSection } from "./panelParts.ts";
import { partCard } from "./partCard.ts";
import { choosePartMaterial, partMaterials } from "./partMaterial.ts";

export function voxelsPanel(page: VoxelizeState, model: ImportedModel): HTMLElement[] {
  return [voxelsSection(page, model), materialsSection(page, model)];
}

function voxelsSection(page: VoxelizeState, { id, elements, cellSize }: ImportedModel): HTMLElement {
  const again = iconAndText("rotate", words.again, "voxelize-button wide");
  again.addEventListener("click", () => changeModels(page, (mine) => withDraftAgain(mine, id)));
  const facts = factList([
    [words.size, words.dimensions(measuredParts({ elements }).size.map(shownNumber))],
    [words.voxelSize, words.metres(cellSize)],
  ]);
  return panelSection(words.voxels, facts, again, help(words.againHelp));
}

function materialsSection(page: VoxelizeState, { id, elements }: ImportedModel): HTMLElement {
  const materials = partMaterials(elements);
  const lost = page.notices.get(elements);
  return panelSection(
    words.materials,
    ...(lost === undefined ? [] : [notice("warning", lost)]),
    ...elements.map((part, index) =>
      partCard(page, { part, index, material: materials[index] ?? { palette: null, gameMaterial: null } }, {
        chooseMaterial: () => void choosePartMaterial(page, id, index),
        remove: null,
      }),
    ),
  );
}
