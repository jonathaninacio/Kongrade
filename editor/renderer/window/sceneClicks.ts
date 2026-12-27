/**
 * The clicks in the 3D view: they select, open the menu of the right button, or place a card of the catalogue.
 */

import { selectClickedCopy } from "../create/clickSelection.ts";
import { copyAt, createHit, focusCopy } from "../create/elementUnderMouse.ts";
import { modState } from "../create/modState.ts";
import { placeAt3d } from "../create/placeAsset.ts";
import { copyHandles } from "../handles/copyHandles.ts";
import { isDraggingGrip } from "../handles/grips.ts";
import { selectModifierTerrain } from "../map/modifierTerrain.ts";
import { select } from "../map/selectElement.ts";
import { SHAPE_GROUND } from "../map/shapeGround.ts";
import { openModMenu } from "../menus/copyMenu.ts";
import { openMapElementMenu } from "../menus/mapElementMenu.ts";
import { pickTargets } from "../scene/drawnElements.ts";
import { elementHandles } from "../scene/moveHandles.ts";
import { aim, pick, pickAny, raycaster } from "../scene/picking.ts";
import { firstPerson, modeGroups, renderer } from "../scene/scene3d.ts";
import { endSelectionBox } from "../scene/selectionBox.ts";
import { cutAway, slice } from "../slice/slicePlane.ts";
import { text } from "../strings.ts";
import { statusCursor } from "./pageElements.ts";
import { windowState } from "./windowState.ts";

/** A click where the mouse moved farther than this is a drag, in pixels. */
const DRAG_DISTANCE = 4;
/** The mouse rests this long before its place is read, in milliseconds. The terrain has millions of triangles. */
const REST_TIME = 120;

/** The buttons of the mouse, as the browser numbers them. */
const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;

let restTimer: number | undefined;

/** Runs once, when the window opens. */
export function setUpSceneClicks(): void {
  const view = renderer.domElement;
  view.addEventListener("pointerdown", startClick);
  view.addEventListener("pointerup", endClick);
  view.addEventListener("dblclick", goToClicked);
  view.addEventListener("pointercancel", () => {
    if (windowState.boxDrag !== null) {
      endSelectionBox();
    }
  });
  view.addEventListener("pointermove", (event) => {
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(() => showPlace(event), REST_TIME);
  });
}

/** A click that begins on a handle moves the element. It selects nothing. */
function startClick({ clientX, clientY }: PointerEvent): void {
  const isOnHandle = [elementHandles, copyHandles].some(({ dragging, axis }) => dragging || axis !== null);
  windowState.pressedAt = { x: clientX, y: clientY };
  windowState.pressedOnHandle = slice.isHandling || isOnHandle || isDraggingGrip();
}

function endClick(event: PointerEvent): void {
  if (isDrag(event)) {
    return;
  }
  const isCreate = windowState.environment === "create";
  if (event.button === RIGHT_BUTTON) {
    (isCreate ? openModMenu : openMapElementMenu)(event);
    return;
  }
  // In first person, a click only gives the mouse back to the camera.
  if (event.button !== LEFT_BUTTON || windowState.pressedOnHandle || firstPerson.isActive) {
    return;
  }
  (isCreate ? clickMod : clickMap)(event);
}

function isDrag({ clientX, clientY }: PointerEvent): boolean {
  const start = windowState.pressedAt;
  return start === null || Math.hypot(clientX - start.x, clientY - start.y) > DRAG_DISTANCE;
}

/** In Create, a click places the card that is chosen. Without one, it selects. */
function clickMod(event: PointerEvent): void {
  if (modState.armedAsset !== null) {
    placeAt3d(event);
    return;
  }
  const hit = copyAt(event);
  selectClickedCopy(hit?.id ?? null, event.shiftKey, hit?.box);
}

function clickMap(event: PointerEvent): void {
  const found = pickAny(event);
  if (found === SHAPE_GROUND) {
    selectModifierTerrain();
  } else {
    select(found, false, true, event.shiftKey);
  }
}

/** A double click goes to the element. */
function goToClicked(event: MouseEvent): void {
  if (windowState.environment === "create") {
    const hit = modState.armedAsset === null ? copyAt(event) : null;
    if (hit !== null) {
      focusCopy(hit.id);
    }
    return;
  }
  const found = pick(event);
  if (found !== null) {
    select(found, true);
  }
}

/** Shows the place on the terrain under the mouse, in the bar at the bottom. */
function showPlace(event: PointerEvent): void {
  aim(event);
  const hit =
    windowState.environment === "create"
      ? createHit()
      : raycaster.intersectObject(modeGroups.scene, true).find((candidate) => pickTargets.has(candidate.object) && !cutAway(candidate));
  const [x = 0, y = 0, z = 0] = (hit?.point.toArray() ?? []).map((value) => Math.round(value * 10) / 10);
  statusCursor.textContent = hit === undefined ? "" : text.cursor(x, y, z);
}
