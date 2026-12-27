/**
 * The two ways to look around: turning around a point, or walking through the map in first person.
 */

import * as THREE from "three";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { orbitDepth } from "../../viewer/screen/orbitDepth.ts";
import { text } from "../strings.ts";
import { firstPersonButton, firstPersonKeys, orbitButton } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { keyNames } from "./firstPersonCamera.ts";
import { AHEAD_METRES, depthOf, pointAhead, setOrbitDepth, viewHit } from "./orbitDepth.ts";
import { raycaster } from "./picking.ts";
import { camera, controls, firstPerson } from "./scene3d.ts";
import { leaveSeeThrough } from "./seeThrough.ts";

function showCameraMode(on: boolean): void {
  for (const [button, chosen] of [[orbitButton, !on], [firstPersonButton, on]] as const) {
    button.classList.toggle("selected", chosen);
    button.setAttribute("aria-pressed", String(chosen));
  }
}

/** How long the keys show at the bottom of the window, each time that the first person starts. */
const KEYS_SHOWN_MILLISECONDS = 10_000;

function showFirstPersonKeys(on: boolean): void {
  window.clearTimeout(windowState.keysTimer);
  firstPersonKeys.hidden = !on;
  document.body.classList.toggle("first-person-keys-shown", on);
  if (!on) {
    return;
  }
  windowState.keysTimer = window.setTimeout(() => showFirstPersonKeys(false), KEYS_SHOWN_MILLISECONDS);
  void keyNames().then((nameOf) => {
    firstPersonKeys.replaceChildren(
      ...text.camera.keys(nameOf).map(([key, does]) => {
        const shown = makeElement("span", "");
        shown.append(makeElement("kbd", key), does);
        return shown;
      }),
    );
  });
}

export function setFirstPerson(on: boolean): void {
  showCameraMode(on);
  if (on === firstPerson.isActive) {
    return;
  }
  leaveSeeThrough();
  showFirstPersonKeys(on);
  if (on) {
    controls.enabled = false;
    firstPerson.enter();
  } else {
    firstPerson.leave();
    // After the visit, the camera turns again around what is in front of it, or around a point a little ahead. It
    // does not go on with the movement that it had before the visit.
    controls.target.copy(pointAhead());
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    setOrbitDepth(orbitDepth(AHEAD_METRES, depthOf(viewHit()), null));
    controls.enabled = true;
    controls.update();
  }
}

/** Runs once, when the window opens. */
export function setUpFirstPerson(): void {
  // The two buttons Orbit and First person, at the top of the 3D view.
  orbitButton.append(icon("orbit", 17), text.camera.orbit);
  firstPersonButton.append(icon("walk", 17), text.camera.firstPerson);
  orbitButton.title = text.camera.orbitHelp;
  firstPersonButton.title = text.camera.firstPersonHelp;
  showCameraMode(false);
}
