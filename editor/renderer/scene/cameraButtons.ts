/**
 * The buttons of the camera: they can be used once there is something to look at.
 */

import { modState } from "../create/modState.ts";
import { mapState } from "../map/mapState.ts";
import { firstPersonButton, orbitButton } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { setFirstPerson } from "./firstPerson.ts";

/** The camera can move when there is something to look at: a map in View, or a mod in Create. */
export function updateCameraButtons(): void {
  const nothingOpen = windowState.environment === "create" ? modState.modDocument === null : mapState.openMod === null && mapState.openGameMap === null;
  orbitButton.disabled = nothingOpen;
  firstPersonButton.disabled = nothingOpen;
  if (nothingOpen) {
    setFirstPerson(false);
  }
}
