/**
 * The sublayers of a map of the game.
 *
 * A sublayer is only a range of heights. The game has areas of the class "FloorArea" for this: each one says the number
 * of its sublayer, and covers its heights.
 * A sublayer can have several areas.
 */

import { numberOfField } from "../../../core/formats/plainFields.ts";
import type { SceneObject } from "./mapTypes.ts";
import { simpleShapeOf } from "./simpleShape.ts";

/** The class of these areas. */
export const SUBLAYER_AREA = "FloorArea";

/** In metres. */
export interface HeightRange {
  readonly bottom: number;
  readonly top: number;
}

export interface Sublayer extends HeightRange {
  /** Its number. 1 is the highest sublayer. */
  readonly index: number;
}

export function inHeights(y: number, { bottom, top }: HeightRange): boolean {
  return y >= bottom && y <= top;
}

/** True when a part of a box is in the range. */
export function reachesHeights(centerY: number, height: number, { bottom, top }: HeightRange): boolean {
  const half = Math.abs(height) / 2;
  return centerY + half >= bottom && centerY - half <= top;
}

type AreaInput = Pick<SceneObject, "list" | "className" | "pieceGeometry" | "position" | "scale" | "fields">;

/** The sublayers of a map, the highest one first. An area with a number below 1 is not a sublayer. */
export function sublayersOf(objects: readonly AreaInput[]): Sublayer[] {
  const found = new Map<number, HeightRange>();
  for (const area of objects.filter(({ className }) => className === SUBLAYER_AREA)) {
    const index = numberOfField(area.fields, "FloorIdx");
    const heights = heightsOf(area);
    if (index !== null && index >= 1 && heights !== null) {
      const { bottom, top } = found.get(index) ?? heights;
      found.set(index, { bottom: Math.min(bottom, heights.bottom), top: Math.max(top, heights.top) });
    }
  }
  return [...found].map(([index, heights]) => ({ index, ...heights })).sort((a, b) => a.index - b.index);
}

function heightsOf(area: AreaInput): HeightRange | null {
  const shape = simpleShapeOf(area);
  if (shape === null) {
    return null;
  }
  const height = shape.size * area.scale[1];
  const y = area.position[1];
  const bottom = shape.origin === "center" ? y - height / 2 : shape.origin === "top" ? y - height : y;
  return { bottom, top: bottom + height };
}
