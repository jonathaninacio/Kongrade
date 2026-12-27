/**
 * Copying the elements of a mod and pasting them, even in another mod.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { PASTE_STEP, withClipboardPasted } from "../../viewer/aiActions/clipboard.ts";
import { modAssetOf } from "../../viewer/document/modAssets.ts";
import { copiedPlacements } from "../../viewer/document/pastePlacements.ts";
import { aim, raycaster } from "../scene/picking.ts";
import { controls, renderer } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { createHit } from "./elementUnderMouse.ts";
import { isTunnel } from "./modElements.ts";
import { modState } from "./modState.ts";
import { selectCopies } from "./selectElement.ts";

/**
 * Puts copies of the mod in the clipboard of Create. The parts of a sublayer that are always there, such as its
 * tunnels, are left out.
 */
export function copyCopies(ids: readonly string[]): void {
  if (modState.modDocument === null) {
    return;
  }
  const copied = copiedPlacements(modState.modDocument, ids.filter((id) => !isTunnel(id)));
  if (copied.length === 0) {
    return;
  }
  modState.copyClipboard = copied;
  const mod = modState.modDocument;
  modState.copyClipboardAssets = [...new Set(copied.map((placement) => placement.assetKey))].flatMap((key) => modAssetOf(mod, key) ?? []);
  statusText.textContent = text.copiesCopied(copied.length);
}

/**
 * Pastes the elements of the clipboard, and selects them. A group copied whole becomes a new group.
 * With `at`, they go under the mouse, on what it points at. Else they go beside the elements that they come from.
 */
export function pasteCopies(at: MouseEvent | null): void {
  if (modState.modDocument === null) {
    return;
  }
  if (modState.copyClipboard.length === 0) {
    statusText.textContent = text.nothingToPaste;
    return;
  }
  const places = modState.copyClipboard.map((placement) => placement.position);
  const middle: Vector3 = [
    places.reduce((sum, place) => sum + place[0], 0) / places.length,
    Math.min(...places.map((place) => place[1])),
    places.reduce((sum, place) => sum + place[2], 0) / places.length,
  ];
  let offset = PASTE_STEP;
  if (at !== null) {
    aim(at);
    const point = createHit()?.point ?? raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -controls.target.y), new THREE.Vector3());
    if (point !== null) {
      offset = [point.x - middle[0], point.y - middle[1], point.z - middle[2]];
    }
  }
  pasteCopiesBy(offset);
}

/** Pastes the copies, moved by `offset`, and selects them. */
function pasteCopiesBy(offset: Vector3): string[] {
  if (modState.modDocument === null) {
    return [];
  }
  const made = withClipboardPasted(modState.modDocument, { placements: modState.copyClipboard, assets: modState.copyClipboardAssets }, offset);
  setModDocument(made.document);
  selectCopies(made.ids);
  statusText.textContent = text.copiesPasted(made.ids.length);
  return made.ids;
}

/** Runs once, when the window opens. */
export function setUpClipboard(): void {
  renderer.domElement.addEventListener("pointermove", (event) => {
    modState.viewPointer = event;
  });
  renderer.domElement.addEventListener("pointerleave", () => {
    modState.viewPointer = null;
  });
}
