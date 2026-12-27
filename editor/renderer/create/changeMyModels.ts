/**
 * Changes the user's own 3D models: those of the catalogue, and their copies in the open mod.
 */

import type { ModelCard } from "../../viewer/catalogue/blockCards.ts";
import { withModelBrought, withModelsFollowing, withoutOfferedModel } from "../../viewer/catalogue/models/modelsInMod.ts";
import { type MyModels, NO_MODELS } from "../../viewer/catalogue/models/myModels.ts";
import { modelsOf } from "../../viewer/document/importedModel.ts";
import { showCatalogue } from "../catalogue/catalogueCards.ts";
import { text } from "../strings.ts";
import { setModelsAndMod, showVoxelizePage } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { editedNow, restartHistory } from "./editedState.ts";
import { keepMyModels, modelsAreKept } from "./keepMyModels.ts";
import { modState } from "./modState.ts";

/** Changes the models. Their copies in the open mod follow, and it is one step of Undo. */
export function changeMyModels(mine: MyModels): void {
  // The models that were only tried are not in the history, so the ones of the history are those before the change.
  const before = modState.editHistory.present.mine.models;
  const mod = modState.modDocument;
  setModelsAndMod({ mine, document: mod === null ? null : withModelsFollowing(mod, before, mine.models) });
}

/** The id, in the catalogue, of a model of the open mod. A model that is not in the catalogue is added to it. */
export function idInCatalogue(modelId: string): string | null {
  const mod = modState.modDocument;
  const model = mod === null ? undefined : modelsOf(mod).find(({ id }) => id === modelId);
  if (mod === null || model === undefined) {
    return null;
  }
  const { catalogueId = crypto.randomUUID() } = model;
  if (!modState.myModels.models.some(({ id }) => id === catalogueId)) {
    setModelsAndMod(withModelBrought(modState.myModels, mod, modelId, catalogueId));
    statusText.textContent = text.voxelizePage.broughtToCatalogue(model.name);
  }
  return catalogueId;
}

/** Takes a model out of the catalogue. Its copies in the maps stay. */
export function removeModelCard(card: ModelCard): void {
  setModelsAndMod(withoutOfferedModel(editedNow(), card, crypto.randomUUID()));
}

/** Takes all the models out of the catalogue. The answer comes once the file is gone. */
export function removeAllModels(): Promise<void> {
  setModelsAndMod({ mine: NO_MODELS, document: modState.modDocument });
  return keepMyModels();
}

/** Runs once, when the window opens. */
export function setUpMyModels(): void {
  void api.myModels().then(
    (stored) => {
      modState.myModels = stored;
      modelsAreKept(stored);
      // Without this, the first Undo would take the models away.
      restartHistory();
      showCatalogue();
      showVoxelizePage();
    },
    (error: unknown) => {
      statusText.textContent = errorText(error);
    },
  );
}
