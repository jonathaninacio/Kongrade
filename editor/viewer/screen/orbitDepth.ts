/**
 * How far in front of the camera the point is that the camera turns around.
 *
 * The wheel multiplies the distance to this point. So when the user zooms in for long, the point comes very close, and
 * the wheel then moves the view by almost nothing. To avoid it, each zoom starts by putting the point at a good
 * distance.
 */

/** Closer than this, in metres, the wheel would move the view too little. */
export const MINIMUM_ORBIT = 1;
/** The distance when nothing better is known, in metres. */
export const DEFAULT_ORBIT = 50;

/**
 * The distance for a zoom that starts now. All the distances are measured along the view.
 *
 * `current` is the distance now. `underMouse` is the distance to what is under the mouse, or null. `sceneMiddle` is the
 * distance to the middle of the map. It is null when the camera is in the map, or looks away from it.
 */
export function orbitDepth(current: number, underMouse: number | null, sceneMiddle: number | null): number {
  if (isFarEnough(underMouse)) {
    return underMouse;
  }
  const known = [current, sceneMiddle].filter(isFarEnough);
  return known.length === 0 ? DEFAULT_ORBIT : Math.max(...known);
}

function isFarEnough(distance: number | null): distance is number {
  return distance !== null && Number.isFinite(distance) && distance >= MINIMUM_ORBIT;
}
