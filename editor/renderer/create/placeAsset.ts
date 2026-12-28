/**
 * Places a card of the catalogue in the mod, where the user clicks or drops it.
 */

import * as THREE from "three";
import { RETURN_CANNON_KEY, TUNNEL_OUT_KEY } from "../../viewer/blocks/blockKeys.ts";
import { cardName, type CardRefusal, placedCard } from "../../viewer/catalogue/placeCard.ts";
import { ASSET_DRAG_TYPE } from "../catalogue/assetCard.ts";
import { BUILT_IN_ASSETS, type Placeable, SOLID_TOOL_ASSETS } from "../catalogue/builtInCards.ts";
import { modelCards } from "../catalogue/catalogueCards.ts";
import { closeMenu } from "../menus/contextMenu.ts";
import { aim, raycaster } from "../scene/picking.ts";
import { controls, renderer } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { armAsset } from "../window/chosenTool.ts";
import { statusText } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { createHit } from "./elementUnderMouse.ts";
import { modState } from "./modState.ts";

/**
 * The cards that place one element, and the user then has the tool "select" again: the tools W, E and D, and what a mod
 * can only have once.
 */
const PLACED_ONCE: ReadonlySet<string> = new Set([...SOLID_TOOL_ASSETS.map(({ key }) => key), TUNNEL_OUT_KEY, RETURN_CANNON_KEY]);

/** Places a copy of the card that is chosen. */
export function placeAt3d(event: MouseEvent): void {
  const chosen = modState.armedAsset;
  if (chosen === null) {
    return;
  }
  placeAsset(chosen, event);
  if (PLACED_ONCE.has(chosen.key)) {
    armAsset(null);
  }
}

function placeAsset(asset: Placeable, event: MouseEvent): void {
  if (modState.modDocument === null) {
    statusText.textContent = text.createNeedsMod;
    return;
  }
  const place = placeUnderMouse(event);
  if (place === null) {
    return;
  }
  const name = cardName(asset);
  const placed = placedCard(modState.modDocument, asset, name, [place.x, place.y, place.z]);
  if (typeof placed === "string") {
    statusText.textContent = refusalText(placed, name);
    return;
  }
  setModDocument(placed);
  statusText.textContent = text.placed(name, placed.placements.length);
}

/** The place on the mod under the mouse. Beside the mod, it is at the height that the view looks at. */
function placeUnderMouse(event: MouseEvent): THREE.Vector3 | null {
  aim(event);
  const level = new THREE.Plane(new THREE.Vector3(0, 1, 0), -controls.target.y);
  return createHit()?.point ?? raycaster.ray.intersectPlane(level, new THREE.Vector3());
}

function refusalText(refusal: CardRefusal, name: string): string {
  const words = text.builtIns;
  if (refusal === "exitThere") {
    return words.exitThere;
  }
  return refusal === "sublayerOnly" ? words.sublayerOnly(name) : words.alreadyThere(name);
}

/** Every card that can be dragged into the view. */
function allCards(): readonly Placeable[] {
  return [...BUILT_IN_ASSETS, ...SOLID_TOOL_ASSETS, ...modelCards(), ...modState.builds, ...modState.gameNpcs, ...modState.catalogue.assets];
}

/** Runs once, when the window opens. */
export function setUpPlaceAsset(): void {
  const view = renderer.domElement;
  view.addEventListener("dragover", (event) => {
    const { dataTransfer } = event;
    if (windowState.environment === "create" && dataTransfer?.types.includes(ASSET_DRAG_TYPE) === true) {
      event.preventDefault();
      dataTransfer.dropEffect = modState.modDocument === null ? "none" : "copy";
    }
  });
  view.addEventListener("drop", (event) => {
    const key = windowState.environment === "create" ? event.dataTransfer?.getData(ASSET_DRAG_TYPE) : undefined;
    const asset = allCards().find((card) => card.key === key);
    if (asset !== undefined) {
      event.preventDefault();
      placeAsset(asset, event);
    }
  });
  view.addEventListener("wheel", closeMenu, { passive: true });
}
