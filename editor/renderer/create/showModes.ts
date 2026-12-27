/**
 * Shows in Create what belongs to the current mode.
 */

import { drawingModes } from "../creator/drawnElement.ts";
import { volumeOf } from "../scene/drawingFacts.ts";
import { hideForCopyIsolation, restoreCopyIsolation } from "../scene/isolatedElements.ts";
import { creatorScene } from "../scene/scene3d.ts";
import { windowState } from "../window/windowState.ts";
import { showPreview } from "./terrainBake.ts";

/** An element of the editor has its own modes. An area copied from the game shows in the mode of its volume. */
export function showCreateModes(): void {
  restoreCopyIsolation();
  const { currentMode } = windowState;
  for (const drawing of creatorScene.group.children) {
    drawing.visible = drawingModes(drawing)?.includes(currentMode) ?? drawing.visible;
  }
  creatorScene.group.traverse((node) => {
    node.visible = volumeOf(node) === undefined ? node.visible : volumeOf(node)?.mode === currentMode;
  });
  showPreview();
  hideForCopyIsolation();
}
