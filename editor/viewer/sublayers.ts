/**
 * The sublayers of a map (the game's "floors"): no element carries a floor number; a floor is the height its
 * `FloorArea_Area` boxes cover (class "FloorArea", field `FloorIdx` 1, 2…: the floor the game takes DK to be on, with
 * its music and effects). A floor may have several boxes (the desert's floor 2 has three): it covers them all.
 * Read in the 20 main maps of the game.
 */

import { simpleShapeOf } from "./editModes.ts";
import type { SceneObject } from "./sceneData.ts";

/** Heights (Y, metres), from `bottom` to `top`. */
export interface HeightRange {
  readonly bottom: number;
  readonly top: number;
}

export interface Sublayer extends HeightRange {
  /** Its `FloorIdx` (1 is the top one). */
  readonly index: number;
}

/** Whether a height is inside a range (its ends included). */
export function inHeights(y: number, range: HeightRange): boolean {
  return y >= range.bottom && y <= range.top;
}

/** Whether a box standing at `centerY`, `height` tall, reaches into a range. */
export function reachesHeights(centerY: number, height: number, range: HeightRange): boolean {
  return centerY + Math.abs(height) / 2 >= range.bottom && centerY - Math.abs(height) / 2 <= range.top;
}

function numberOf(value: unknown): number | null {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "object" && value !== null) {
    for (const inner of Object.values(value)) {
      if (typeof inner === "number") {
        return inner;
      }
    }
  }
  return null;
}

/** The sublayers of a map, by their index; an index below 1 (the city's −1) is not a sublayer. */
export function sublayersOf(objects: readonly Pick<SceneObject, "list" | "className" | "pieceGeometry" | "position" | "scale" | "fields">[]): Sublayer[] {
  const byIndex = new Map<number, { bottom: number; top: number }>();
  for (const object of objects) {
    if (object.className !== "FloorArea") {
      continue;
    }
    const index = numberOf(object.fields["FloorIdx"]);
    const shape = simpleShapeOf(object);
    if (index === null || index < 1 || shape === null) {
      continue;
    }
    const height = shape.size * object.scale[1];
    const y = object.position[1];
    const bottom = shape.origin === "center" ? y - height / 2 : shape.origin === "top" ? y - height : y;
    const known = byIndex.get(index);
    byIndex.set(index, known === undefined ? { bottom, top: bottom + height } : { bottom: Math.min(known.bottom, bottom), top: Math.max(known.top, bottom + height) });
  }
  return [...byIndex].map(([index, range]) => ({ index, ...range })).sort((a, b) => a.index - b.index);
}
