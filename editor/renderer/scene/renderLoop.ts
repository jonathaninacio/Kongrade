/**
 * Draws the scene again when something changed, and only then: an editor left open must not keep the computer busy.
 */

import { windowState } from "../window/windowState.ts";

/**
 * The view is drawn only when it may have changed:
 * - while the camera moves;
 * - for a moment after each key, click or turn of the wheel;
 * - when `requestRender` asks for it.
 * A still view is also drawn a few times each second, because something may have loaded meanwhile. The graphics card
 * then has almost nothing to do.
 */
export const AFTER_INPUT_MILLISECONDS = 700;
export const IDLE_FRAME_MILLISECONDS = 250;

export function requestRender(milliseconds = 0): void {
  windowState.renderUntil = Math.max(windowState.renderUntil, performance.now() + milliseconds);
}
