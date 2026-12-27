/**
 * The box that the user draws with Ctrl and the mouse, to select several elements at once.
 */

import type { Box3 } from "three";
import { makeElement } from "../../../ui/makeElement.ts";
import { clickedCopies } from "../../viewer/document/groups.ts";
import type { ScreenPoint, ScreenRectangle } from "../../viewer/screen/screenTypes.ts";
import { selectionAfterBox } from "../../viewer/screen/selection.ts";
import { entirelyInside, isBoxDrag, rectangleBetween } from "../../viewer/screen/selectionBox.ts";
import { isTunnel } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { selectCopies } from "../create/selectElement.ts";
import { copyHandles } from "../handles/copyHandles.ts";
import { isDraggingGrip } from "../handles/grips.ts";
import { mapState } from "../map/mapState.ts";
import { slice } from "../slice/slicePlane.ts";
import { selectAll } from "../window/actions.ts";
import { windowState } from "../window/windowState.ts";
import { mapBoxes, modBoxes, screenCorners } from "./elementBoxes.ts";
import { elementHandles } from "./moveHandles.ts";
import { requestRender } from "./renderLoop.ts";
import { controls, firstPerson, renderer } from "./scene3d.ts";

const LEFT_BUTTON = 0;

const selectionBox = makeElement("div", "", "selection-box");
selectionBox.hidden = true;

/** Runs once, when the window opens. */
export function setUpSelectionBox(): void {
  const view = renderer.domElement;
  document.body.append(selectionBox);
  // This listener runs before the one of the camera, which stays still while the box is drawn.
  view.addEventListener("pointerdown", startBox, { capture: true });
  view.addEventListener("pointermove", drawBox);
  view.addEventListener("pointerup", selectInBox);
}

function startBox(event: PointerEvent): void {
  if (windowState.boxDrag !== null || !canStartBox(event)) {
    return;
  }
  const place = placeOf(event);
  windowState.boxDrag = { start: place, end: place, pointerId: event.pointerId };
  controls.enabled = false;
  renderer.domElement.setPointerCapture(event.pointerId);
}

/** Ctrl is needed, because a plain drag turns the view. */
function canStartBox({ button, ctrlKey, metaKey }: PointerEvent): boolean {
  const isAsked = button === LEFT_BUTTON && (ctrlKey || metaKey) && windowState.currentTool === "select";
  const isPlacingCard = windowState.environment === "create" && modState.armedAsset !== null;
  return isAsked && controls.enabled && !firstPerson.isActive && !isOnHandle() && !isPlacingCard;
}

function isOnHandle(): boolean {
  return slice.isHandling || isDraggingGrip() || [elementHandles, copyHandles].some(({ dragging, axis }) => dragging || axis !== null);
}

function drawBox(event: PointerEvent): void {
  const drag = windowState.boxDrag;
  if (drag === null || event.pointerId !== drag.pointerId) {
    return;
  }
  drag.end = placeOf(event);
  const { left, top, right, bottom } = rectangleBetween(drag.start, drag.end);
  selectionBox.hidden = !isBoxDrag(drag.start, drag.end);
  Object.assign(selectionBox.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
}

function selectInBox(event: PointerEvent): void {
  const drag = windowState.boxDrag;
  if (drag === null || event.pointerId !== drag.pointerId) {
    return;
  }
  endSelectionBox();
  const end = placeOf(event);
  // When the mouse barely moved, this is a click. The clicks have their own listener.
  if (!isBoxDrag(drag.start, end)) {
    return;
  }
  const rect = rectangleBetween(drag.start, end);
  if (windowState.environment === "create") {
    selectCopies(selectionAfterBox(modState.copySelection, inside(modBoxes(), rect).flatMap(withItsGroup), event.shiftKey));
  } else {
    selectAll(selectionAfterBox(mapState.selection, inside(mapBoxes(), rect), event.shiftKey));
  }
  requestRender();
}

export function endSelectionBox(): void {
  windowState.boxDrag = null;
  selectionBox.hidden = true;
  controls.enabled = true;
}

function inside<Element>(boxes: ReadonlyMap<Element, Box3>, rect: ScreenRectangle): Element[] {
  return [...boxes].filter(([, box]) => entirelyInside(screenCorners(box), rect)).map(([element]) => element);
}

/** One element of a group brings the whole group. */
function withItsGroup(id: string): readonly string[] {
  return modState.modDocument === null || isTunnel(id) ? [id] : clickedCopies(modState.modDocument, id);
}

function placeOf({ clientX, clientY }: PointerEvent): ScreenPoint {
  return { x: clientX, y: clientY };
}
