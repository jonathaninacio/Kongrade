/**
 * The drawings hidden while only the selected elements are shown.
 */

import * as THREE from "three";
import { makeElement } from "../../../ui/makeElement.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { modState } from "../create/modState.ts";
import { toolGroups } from "../map/mapDrawings.ts";
import { mapState } from "../map/mapState.ts";
import { text } from "../strings.ts";
import { windowState } from "../window/windowState.ts";
import { pickTargets } from "./drawnElements.ts";
import { requestRender } from "./renderLoop.ts";
import { creatorScene, modeGroups, previewGroup } from "./scene3d.ts";

export const isolateButton = makeElement("button");
export const hiddenByIsolation: THREE.Object3D[] = [];

/** Whether a drawing shows one of these elements. A drawing can be a group of a piece, or a tool. */
export function shows(node: THREE.Object3D, objects: ReadonlySet<SceneObject>): boolean {
  for (const object of objects) {
    if (toolGroups.get(object) === node) {
      return true;
    }
  }
  let found = false;
  node.traverse((child) => {
    const shown = pickTargets.get(child);
    found ||= shown !== undefined && objects.has(shown);
  });
  return found;
}

/** The button "Isolate" can be used while something is selected. */
export function updateIsolateButton(): void {
  const on = windowState.environment === "create" ? modState.isolatedCopies !== null : mapState.isolated !== null;
  isolateButton.classList.toggle("pressed", on);
  isolateButton.disabled = !on && (windowState.environment === "create" ? modState.copySelection.length === 0 : mapState.selection.length === 0);
  isolateButton.title = on ? text.tools.showAll : text.tools.isolate;
}
const hiddenByCopyIsolation: THREE.Object3D[] = [];

export function applyCopyIsolation(): void {
  restoreCopyIsolation();
  hideForCopyIsolation();
}

export function restoreCopyIsolation(): void {
  for (const node of hiddenByCopyIsolation) {
    node.visible = true;
  }
  hiddenByCopyIsolation.length = 0;
}

export function hideForCopyIsolation(): void {
  const kept = modState.isolatedCopies;
  if (kept !== null && windowState.environment === "create") {
    const idOf = (name: string): string | null => /^(?:placement|tunnel|tube)-(.+)$/.exec(name)?.[1] ?? null;
    const others = [...creatorScene.group.children, ...previewGroup.children].filter((node) => {
      const id = idOf(node.name);
      return id !== null && !kept.has(id);
    });
    for (const node of [...others, ...Object.values(modeGroups).flatMap((group) => group.children)]) {
      if (node.visible) {
        node.visible = false;
        hiddenByCopyIsolation.push(node);
      }
    }
  }
  updateIsolateButton();
  requestRender();
}
