/**
 * Saves the user's 3D models by itself, after each change.
 */

import type { MyModels } from "../../viewer/catalogue/models/myModels.ts";
import { myModelsFile } from "../../viewer/catalogue/models/readMyModels.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { modState } from "./modState.ts";

/** The models as the file has them. */
let kept: MyModels = modState.myModels;
/** The save that runs now, and those that wait for it. */
let saves = Promise.resolve();

/** The window has read these models in the file. */
export function modelsAreKept(models: MyModels): void {
  kept = models;
}

/**
 * The answer comes once the file is up to date. The models can be heavy, so a save waits for the end of the one before.
 * It then saves all the changes made meanwhile.
 */
export function keepMyModels(): Promise<void> {
  saves = saves.then(saveChanges);
  return saves;
}

async function saveChanges(): Promise<void> {
  const { myModels, tryingMaterial } = modState;
  // A material that is only tried is not saved. The choice comes after, and it is.
  if (myModels === kept || tryingMaterial) {
    return;
  }
  kept = myModels;
  try {
    await api.saveMyModels(myModelsFile(myModels));
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
}
