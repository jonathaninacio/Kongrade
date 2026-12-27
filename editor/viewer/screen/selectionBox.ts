/**
 * The box that the user draws to select several elements: Ctrl, and a drag with the left button.
 */

import type { ScreenPoint, ScreenRectangle } from "./screenTypes.ts";

/** A corner of the box around an element. */
export interface ScreenCorner extends ScreenPoint {
  /** False when the corner is behind the camera. */
  readonly inFront: boolean;
}

/** The mouse is still a click when it moved less than this, in pixels. */
const BOX_DRAG_THRESHOLD = 4;

export function rectangleBetween(start: ScreenPoint, end: ScreenPoint): ScreenRectangle {
  return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) };
}

export function isBoxDrag(start: ScreenPoint, end: ScreenPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) > BOX_DRAG_THRESHOLD;
}

/** The box selects an element only when the whole element is inside. */
export function entirelyInside(corners: readonly ScreenCorner[], { left, top, right, bottom }: ScreenRectangle): boolean {
  return corners.length > 0 && corners.every(({ x, y, inFront }) => inFront && x >= left && x <= right && y >= top && y <= bottom);
}
