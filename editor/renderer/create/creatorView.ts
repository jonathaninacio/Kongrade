/**
 * What Create shows: its own scene, or the picture of a baked ground.
 */

import { showModLabels } from "../labels/modLabels.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { mapState } from "../map/mapState.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { creatorScene, mapRoot, renderer } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { showModItems } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { showActionLines } from "./actionLines.ts";
import { drawingOfPlacement } from "./copyDrawings.ts";
import { gameLayerShown } from "./modElements.ts";
import { modState } from "./modState.ts";
import { outlineCopy } from "./outlineCopy.ts";
import { showCreateModes } from "./showModes.ts";

export function drawModAgain(): void {
  creatorScene.show(modState.modDocument, drawingOfPlacement);
  showActionLines(modState.modDocument);
  showModLabels();
  updateLabels();
  showCreateModes();
  outlineCopy();
  // The list and the Properties say the kind and the colours of an element. They are known once its drawing is loaded.
  showModItems();
  requestRender();
}

/**
 * Shows or hides the map of the game. Create shows it only under a mod that changes a sublayer of this map, and only
 * when View has loaded this sublayer.
 */
export function showMapInCreate(): void {
  const shown = windowState.environment !== "create" || gameLayerShown();
  mapRoot.visible = shown;
  renderer.clippingPlanes = shown ? mapState.viewClipping : [];
  if (windowState.environment === "create" && modState.modDocument?.kind === "gameLayer" && !gameLayerShown()) {
    statusText.textContent = text.risky.loadInView(modState.modDocument.stage, modState.modDocument.scenario);
  }
}
