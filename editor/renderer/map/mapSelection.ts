/**
 * Selecting elements of the game's map.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { highlightResults } from "../lists/mapList.ts";
import { clearGroup, modeOfObject, pickTargets } from "../scene/drawnElements.ts";
import { updateIsolateButton } from "../scene/isolatedElements.ts";
import { applyLooks } from "../scene/looks.ts";
import { isModded, MOD_COLOR, ORIGINAL_COLOR } from "../scene/modColors.ts";
import { outlineTargets } from "../scene/outline.ts";
import { outlinePass, selectionGroup } from "../scene/scene3d.ts";
import { goCloseTo } from "../scene/seeThrough.ts";
import { leaveSlice } from "../slice/sliceButtons.ts";
import { setMode, showDetails, updateTools } from "../window/actions.ts";
import { setInfoTab } from "../window/infoWindow.ts";
import { windowState } from "../window/windowState.ts";
import { belongsTo } from "./linkedPairs.ts";
import { showLinksOf } from "./linkLines.ts";
import { toolGroups } from "./mapDrawings.ts";
import { mapState } from "./mapState.ts";
import { MARKER_SIZE } from "./markers.ts";
import { instanceProxies } from "./modelInstances.ts";

/** The camera goes to a box of this size when the element has no drawing, in metres. */
const EMPTY_BOX_SIZE = 3;

/** Selects these elements. The last one is the one that the Properties show. With `focus`, the camera goes to it. */
export function makeSelection(elements: SceneObject[], focus = false, showProperties = true): void {
  leaveSlice();
  const last = elements.at(-1) ?? null;
  if (last !== null && !belongsTo(last, windowState.currentMode)) {
    setMode(modeOfObject.get(last) ?? windowState.currentMode);
  }
  highlightResults(mapState.selection, elements);
  mapState.selection = elements;
  mapState.selected = last;
  updateIsolateButton();
  updateTools();
  if (last !== null && showProperties) {
    setInfoTab("properties");
  }
  outline(elements, last !== null && isModded(last) ? MOD_COLOR : ORIGINAL_COLOR);
  showLinksOf(last);
  applyLooks();
  showDetails(last);
  updateLabels();
  if (last !== null && focus) {
    goCloseTo(boxOf(last));
  }
}

function outline(elements: readonly SceneObject[], color: number): void {
  clearGroup(selectionGroup);
  mapState.selectedMarker = null;
  instanceProxies.clear();
  outlinePass.selectedObjects = elements.flatMap(outlineTargets);
  outlinePass.visibleEdgeColor.setHex(color);
  outlinePass.hiddenEdgeColor.setHex(color);
}

/** The box around everything that shows a selected element. */
function boxOf(object: SceneObject): THREE.Box3 {
  const box = new THREE.Box3();
  const drawings = [
    toolGroups.get(object),
    ...[...pickTargets].filter(([, shown]) => shown === object).map(([drawing]) => drawing),
    ...(instanceProxies.get(object) ?? []).map(({ proxy }) => proxy),
  ];
  drawings.filter((drawing) => drawing !== undefined).forEach((drawing) => box.expandByObject(drawing));
  if (box.isEmpty()) {
    const middle = new THREE.Vector3(...object.position).add(new THREE.Vector3(0, MARKER_SIZE / 2, 0));
    box.setFromCenterAndSize(middle, new THREE.Vector3(EMPTY_BOX_SIZE, EMPTY_BOX_SIZE, EMPTY_BOX_SIZE));
  }
  return box;
}
