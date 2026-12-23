/**
 * How far in front of the camera the point it turns around should be (the orbit's radius), so that the wheel always
 * zooms.
 *
 * The view's controls (three's OrbitControls, zoom toward the cursor) zoom by multiplying the distance between the
 * camera and that point, and put the point back in front of the camera at the new distance: zooming in again and again
 * brings the point onto the camera, and then the wheel (and the move, as fast as that distance) barely moves anything
 * (2026-12-04: a camera 11 km away from the map, its point 0.1 mm in front of it, could not come back). So, when a
 * zoom starts, the point goes at the depth of what is under the cursor; with nothing there, a point too close goes at
 * the depth of the scene's middle (or a default).
 */

/** Closer than this (metres), the point the camera turns around is too close for the wheel to zoom. */
export const MINIMUM_ORBIT = 1;
/** The depth taken when nothing better is known (metres). */
export const DEFAULT_ORBIT = 50;

/**
 * The depth to turn around for a zoom that starts now.
 *   - `current`: the camera's distance to its point now;
 *   - `underCursor`: the depth (along the view) of what is under the cursor, or null;
 *   - `sceneMiddle`: the depth (along the view) of the scene's middle when the camera is outside the scene (far away,
 *     after a flight in first person), or null (inside it, no scene, or the middle behind the camera).
 * What is under the cursor first; else, from outside the scene, at least as far as its middle (so the wheel comes back
 * to it at once, 2026-12-04: 20 m in front of a camera 11 km away, it could not); else the current depth, if not too
 * close; else a default.
 */
export function orbitDepth(current: number, underCursor: number | null, sceneMiddle: number | null): number {
  const usable = (value: number | null): value is number => value !== null && Number.isFinite(value) && value >= MINIMUM_ORBIT;
  if (usable(underCursor)) {
    return underCursor;
  }
  if (usable(sceneMiddle)) {
    return usable(current) ? Math.max(current, sceneMiddle) : sceneMiddle;
  }
  return usable(current) ? current : DEFAULT_ORBIT;
}
