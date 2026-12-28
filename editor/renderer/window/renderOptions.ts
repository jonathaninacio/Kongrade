/**
 * The buttons that show or hide a kind of drawing. The window remembers each choice.
 */

import { icon } from "../../../ui/icons.ts";
import { refreshModDrawings } from "../create/modPieces.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { applyLooks } from "../scene/looks.ts";
import { updateVeil } from "../scene/modColors.ts";
import { modelMeshes, refreshModel } from "../scene/modelLooks.ts";
import { pieceMeshes, refreshPiece } from "../scene/pieceLooks.ts";
import { showRecycleTargets } from "../scene/recycleDrawing.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { creatorScene, modeGroups } from "../scene/scene3d.ts";
import { setVolumeVeilsShown } from "../scene/unitShapes.ts";
import { text } from "../strings.ts";
import { showVoxelizePage } from "./actions.ts";
import { updateTitles } from "./buttonTitles.ts";
import { donkeyKongToggle, element, labelsToggle, modToggle, renderToggle } from "./pageElements.ts";
import { recall, remember } from "./remembered.ts";
import { windowState } from "./windowState.ts";

const skyToggle = element("sky-toggle", HTMLButtonElement);
const boxesToggle = element("boxes-toggle", HTMLButtonElement);

/** Runs once, when the window opens. */
export function setUpRenderOptions(): void {
  skyToggle.append(icon("sky", 19));
  boxesToggle.append(icon("boxes", 19));
  donkeyKongToggle.append(icon("donkeyKong", 19));
  labelsToggle.addEventListener("click", () => setLabelsShown(!windowState.labelsShown));
  skyToggle.addEventListener("click", () => setSkyShown(!windowState.skyShown));
  boxesToggle.addEventListener("click", () => setBoxesShown(!windowState.boxesShown));
  modToggle.addEventListener("click", () => setModShown(!windowState.modShown));
  renderToggle.addEventListener("click", () => setGameRenderShown(!windowState.gameRenderShown));
  donkeyKongToggle.addEventListener("click", () => setDonkeyKongShown(!windowState.donkeyKongShown));
  setSkyShown(recall("sky") === "shown");
  setDonkeyKongShown(windowState.donkeyKongShown);
}

export function setLabelsShown(isShown: boolean): void {
  windowState.labelsShown = isShown;
  keepChoice(labelsToggle, "labels", isShown);
  updateTitles();
  updateLabels();
}

/** While the sky and the distant views are off, they are pale, and a click goes through them. */
function setSkyShown(isShown: boolean): void {
  windowState.skyShown = isShown;
  keepChoice(skyToggle, "sky", isShown);
  skyToggle.title = isShown ? text.toggles.sky.hide : text.toggles.sky.show;
  applyLooks();
  requestRender();
}

/** The see-through boxes of the areas and of the tools. */
export function setBoxesShown(isShown: boolean): void {
  windowState.boxesShown = isShown;
  keepChoice(boxesToggle, "boxes", isShown);
  boxesToggle.title = isShown ? text.toggles.boxes.hide : text.toggles.boxes.show;
  boxesToggle.setAttribute("aria-pressed", String(isShown));
  applyLooks();
  setVolumeVeilsShown(isShown);
  Object.values(modeGroups).forEach((group) => showRecycleTargets(group, isShown));
  creatorScene.setBoxesShown(isShown);
  updateLabels();
  requestRender();
}

/** Red over what the mod adds or changes, blue over what comes from the game. */
export function setModShown(isShown: boolean): void {
  windowState.modShown = isShown;
  keepChoice(modToggle, "mod", isShown);
  updateTitles();
  updateVeil();
}

/** The textures of the game, or one plain colour for each material. */
export function setGameRenderShown(isShown: boolean): void {
  windowState.gameRenderShown = isShown;
  keepChoice(renderToggle, "render", isShown);
  updateTitles();
  pieceMeshes.forEach(refreshPiece);
  modelMeshes.forEach(refreshModel);
  refreshModDrawings();
  showVoxelizePage();
}

/** Donkey Kong beside a 3D model of the user, in Voxelize. */
function setDonkeyKongShown(isShown: boolean): void {
  windowState.donkeyKongShown = isShown;
  keepChoice(donkeyKongToggle, "donkeyKong", isShown);
  donkeyKongToggle.title = isShown ? text.toggles.donkeyKong.hide : text.toggles.donkeyKong.show;
  showVoxelizePage();
}

function keepChoice(button: HTMLButtonElement, name: string, isShown: boolean): void {
  button.classList.toggle("pressed", isShown);
  remember(name, isShown ? "shown" : "hidden");
}
