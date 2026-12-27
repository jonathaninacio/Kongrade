/**
 * How the mouse moves the view: what each button does, and how fast the view zooms and moves.
 */

import type { NumberRange } from "./numberRange.ts";

/**
 * The names say what a drag does with each button. A left click without a drag always selects, and the wheel always
 * zooms.
 */
export const MOUSE_LAYOUTS = ["rotate-left", "pan-left", "rotate-left-pan-right", "pan-left-rotate-right"] as const;
export type MouseLayout = (typeof MOUSE_LAYOUTS)[number];

/** What a drag does: it turns the view, it moves it, or nothing. */
export type MouseDrag = "rotate" | "pan" | null;

export interface MouseButtons {
  readonly left: MouseDrag;
  readonly middle: MouseDrag;
  readonly right: MouseDrag;
}

export const MOUSE_LAYOUT_BUTTONS: Readonly<Record<MouseLayout, MouseButtons>> = {
  "rotate-left": { left: "rotate", middle: "pan", right: null },
  "pan-left": { left: "pan", middle: "rotate", right: null },
  "rotate-left-pan-right": { left: "rotate", middle: null, right: "pan" },
  "pan-left-rotate-right": { left: "pan", middle: null, right: "rotate" },
};

/** The speeds that the user can choose. The usual one is 1. */
export const ZOOM_SPEED: NumberRange = { min: 0.2, max: 3, step: 0.1 };
export const PAN_SPEED: NumberRange = { min: 0.2, max: 3, step: 0.1 };

/**
 * The wheel of a mouse counts in pixels, in lines or in pages (`WheelEvent.deltaMode`). One line or one page is this
 * many pixels.
 */
const PIXELS_BY_DELTA_MODE = [1, 16, 100] as const;
/** One notch of the wheel is 100 pixels. At the speed 1, it brings the view to 95 % of its distance. */
const NOTCH_PIXELS = 100;
const NOTCH_ZOOM = 0.95;

/**
 * What one turn of the wheel does to the distance of the camera: the distance is multiplied by this number. The number
 * is below 1 when the view comes closer. The camera of the 3D view (OrbitControls, in three.js) uses the same formula.
 */
export function wheelDistanceFactor(deltaY: number, deltaMode: number, zoomSpeed: number): number {
  const pixels = deltaY * (PIXELS_BY_DELTA_MODE[deltaMode] ?? 1);
  if (pixels === 0) {
    return 1;
  }
  const closer = NOTCH_ZOOM ** (zoomSpeed * Math.abs(pixels / NOTCH_PIXELS));
  return pixels < 0 ? closer : 1 / closer;
}
