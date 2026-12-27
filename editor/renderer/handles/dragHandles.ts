/**
 * What happens while the user drags the handles of the selected elements of a mod.
 *
 * The handles move an invisible object, the stand-in. The mod follows the stand-in, and only the drawings of the
 * dragged elements are made again until the handles are let go.
 */

import { withBarrelsFollowing } from "../../viewer/blocks/barrel/barrelChains.ts";
import { editedCamera, selectedPlacement } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { elementHandles, followPointer, handleDrags, startHandleDrag } from "../scene/moveHandles.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { controls } from "../scene/scene3d.ts";
import { showModItems } from "../window/actions.ts";
import { windowState } from "../window/windowState.ts";
import { copyHandles, copyStandIn } from "./copyHandles.ts";
import { updateCopyTools } from "./copyTools.ts";
import { endGroupDrag, moveGroup, startGroupDrag } from "./groupDrag.ts";
import { redrawAimed } from "./pointGrip.ts";
import { moveSelected } from "./singleDrag.ts";

/** Runs once, when the window opens. */
export function setUpDragHandles(): void {
  copyHandles.addEventListener("dragging-changed", ({ value }) => {
    const isDragging = value === true;
    // The camera of the view stays still during the drag.
    controls.enabled = !isDragging;
    startHandleDrag(copyHandles, copyStandIn, isDragging);
    if (isDragging) {
      startGroupDrag();
    } else {
      endDrag();
    }
  });
  copyHandles.addEventListener("objectChange", dragSelected);
  window.addEventListener("pointermove", followMissedMove);
}

function dragSelected(): void {
  if (modState.modDocument === null || modState.selectedCopy === null || windowState.currentTool === "select") {
    return;
  }
  followPointer(copyHandles, copyStandIn);
  if (!moveGroup()) {
    moveSelected(windowState.currentTool);
  }
  followBarrels();
  requestRender();
}

/** The Properties show the new values once the handles are let go. The handles of a camera go back onto it. */
function endDrag(): void {
  endGroupDrag();
  showModItems();
  if (editedCamera(selectedPlacement()) !== null) {
    updateCopyTools();
  }
}

/** The barrels that shoot at a dragged element keep aiming at it. */
function followBarrels(): void {
  const before = modState.modDocument;
  if (before === null) {
    return;
  }
  const after = withBarrelsFollowing(before);
  modState.modDocument = after;
  after.placements.filter((placement, index) => placement !== before.placements[index]).forEach(({ id }) => redrawAimed(id));
}

/**
 * The handles of three.js skip a move of the mouse that they cannot place in the view. The drag follows this move all
 * the same, so that it never freezes. Their own listener is on the view, so it has already run.
 */
function followMissedMove(): void {
  for (const handles of [elementHandles, copyHandles]) {
    if (!windowState.pointerFollowed && handleDrags.has(handles)) {
      handles.dispatchEvent({ type: "objectChange" });
    }
  }
}
