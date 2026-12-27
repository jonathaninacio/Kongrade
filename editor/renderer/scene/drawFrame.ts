/**
 * Draws the scene again when something changed, and only then: an editor left open must not keep the computer busy.
 */

import * as THREE from "three";
import { sizeGrips } from "../handles/recycleGrips.ts";
import { slice } from "../slice/slicePlane.ts";
import { view } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { cameraPicture, editorDrawings, lookThrough, seenAim } from "./cameraFrame.ts";
import { drawnWithout } from "./cameraPicture.ts";
import { AFTER_INPUT_MILLISECONDS, IDLE_FRAME_MILLISECONDS, requestRender } from "./renderLoop.ts";
import { camera, composer, controls, firstPerson, outlinePass, renderer, scene } from "./scene3d.ts";
import { leaveSeeThrough } from "./seeThrough.ts";

let lastFrame = 0;
/** The time between two pictures. The first person moves at the same speed on a slow computer and on a fast one. */
const frameTimer = new THREE.Timer();

/** Runs once, when the window opens. */
export function setUpDrawFrame(): void {
  for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup"] as const) {
    window.addEventListener(type, () => requestRender(AFTER_INPUT_MILLISECONDS), { capture: true, passive: true });
  }
  new ResizeObserver(() => requestRender(AFTER_INPUT_MILLISECONDS)).observe(view);
  renderer.setAnimationLoop(() => {
    const seconds = frameTimer.update().getDelta();
    let moving = false;
    const seen = windowState.seenThrough === null ? null : seenAim();
    if (seen !== null) {
      lookThrough(seen);
    } else if (windowState.seenThrough !== null) {
      // The camera that the view looks through does not exist any more. It was deleted or undone, or the user
      // chose another part.
      leaveSeeThrough();
    } else if (firstPerson.isActive) {
      firstPerson.update(seconds);
      moving = true;
    } else {
      // True while the camera moves: during a drag, and while it slows down after it.
      moving = controls.update();
    }
    const now = performance.now();
    if (!moving && now > windowState.renderUntil && now - lastFrame < IDLE_FRAME_MILLISECONDS) {
      return;
    }
    lastFrame = now;
    slice.placeFrame({ width: view.clientWidth, height: view.clientHeight });
    sizeGrips();
    cameraPicture.draw(now);
    // The outline needs one more drawing of the scene, so it is only made while something is selected.
    if (windowState.seenThrough !== null) {
      drawnWithout(editorDrawings(), () => renderer.render(scene, camera));
    } else if (outlinePass.selectedObjects.length > 0) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  });
}
