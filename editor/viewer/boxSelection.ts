/**
 * The selection box of the Select tool (View and Create alike): Ctrl + a drag of the left button, wherever it starts,
 * draws a rectangle, and every element entirely inside it is selected. An element is
 * inside when every corner of its box, seen on the screen, is in the rectangle, and in front of the camera.
 *
 * Plain data, without dependencies on the window (tests/viewer/boxSelection.test.ts).
 */

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** A rectangle on the screen, in pixels: left ≤ right, top ≤ bottom. */
export interface ScreenRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A corner of an element's box on the screen; `inFront` is false when it is behind the camera. */
export interface ScreenCorner extends ScreenPoint {
  readonly inFront: boolean;
}

/** How far (pixels) the pointer must go before a press becomes a box: below it, the press is a click. */
export const BOX_DRAG_THRESHOLD = 4;

/** The rectangle between where the drag started and where the pointer is, whichever way it went. */
export function rectBetween(start: ScreenPoint, end: ScreenPoint): ScreenRect {
  return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) };
}

/** True when the pointer went far enough from where it was pressed for a box (not a click). */
export function isBoxDrag(start: ScreenPoint, end: ScreenPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) > BOX_DRAG_THRESHOLD;
}

/** True when the element whose box has these corners is entirely inside the rectangle (and none behind the camera). */
export function entirelyInside(corners: readonly ScreenCorner[], rect: ScreenRect): boolean {
  return (
    corners.length > 0 &&
    corners.every((corner) => corner.inFront && corner.x >= rect.left && corner.x <= rect.right && corner.y >= rect.top && corner.y <= rect.bottom)
  );
}
