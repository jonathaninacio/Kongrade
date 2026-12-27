/**
 * "Isolate": hides everything but the selected elements.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { modState } from "../create/modState.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { linkLegend } from "../map/linkLines.ts";
import { hiddenBySublayer } from "../map/loadedSublayer.ts";
import { mapState } from "../map/mapState.ts";
import { resizeMarkers } from "../map/markers.ts";
import { placeAllInstances } from "../map/modelInstances.ts";
import { windowState } from "../window/windowState.ts";
import { applyCopyIsolation, hiddenByIsolation, isolateButton, shows, updateIsolateButton } from "./isolatedElements.ts";
import { linkGroup, modeGroups } from "./scene3d.ts";

/** Hides everything but these objects. Null, or no object: shows everything again. */
export function setIsolated(objects: ReadonlySet<SceneObject> | null): void {
  for (const node of hiddenByIsolation) {
    node.visible = !hiddenBySublayer.includes(node);
  }
  hiddenByIsolation.length = 0;
  const isolated = objects !== null && objects.size > 0 ? objects : null;
  linkGroup.visible = isolated === null;
  linkLegend.hidden = isolated !== null || linkLegend.childElementCount === 0;
  mapState.isolated = isolated;
  updateIsolateButton();
  if (isolated !== null) {
    hideOthers(isolated);
  }
  // The objects that look the same share one drawing. The hidden ones get no size in it.
  placeAllInstances();
  resizeMarkers();
  updateLabels();
}

function hideOthers(isolated: ReadonlySet<SceneObject>): void {
  const drawings = Object.values(modeGroups).flatMap((group) => group.children);
  for (const drawing of drawings) {
    if (!(drawing instanceof THREE.InstancedMesh) && drawing.visible && !shows(drawing, isolated)) {
      drawing.visible = false;
      hiddenByIsolation.push(drawing);
    }
  }
}

/** Runs once, when the window opens. */
export function setUpIsolation(): void {
  isolateButton.addEventListener("click", () => {
    if (windowState.environment === "create") {
      modState.isolatedCopies = modState.isolatedCopies !== null ? null : new Set(modState.copySelection);
      applyCopyIsolation();
    } else {
      setIsolated(mapState.isolated !== null ? null : new Set(mapState.selection));
    }
  });
}
