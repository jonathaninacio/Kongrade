/**
 * The materials of the user's game, and the window that chooses one of them.
 */

import { readGamePalettes } from "../create/modPalettes.ts";
import { element } from "../window/pageElements.ts";
import { api } from "../window/viewerApi.ts";
import type { MaterialSource } from "./materialSource.ts";
import { setUpMaterialWindow } from "./materialWindow.ts";

export const gameMaterials: MaterialSource = {
  palettes: readGamePalettes,
  sheet: (material) => api.voxelMaterialSheet(material),
  edible: () => api.edibleMaterials(),
  look: (material) => api.voxelMaterialLook(material),
  texture: (name) => api.colorTexture(name),
};

export const openMaterialWindow = setUpMaterialWindow(element("material-dialog", HTMLDivElement), gameMaterials);
