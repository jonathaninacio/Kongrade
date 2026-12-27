/**
 * The 3D models that an author brings. A model can have several parts, each with its material.
 */

import type { Box } from "../../geometry/box.ts";
import { AXIS_INDEXES } from "../../geometry/vector3.ts";

/** How many numbers a triangle has: X, Y and Z of its three corners. */
export const TRIANGLE_SIZE = 9;

export interface MeshElement {
  /** The triangles, one after the other. The places are in metres, in the frame of the piece. */
  readonly triangles: Float32Array;
  /** The place of its material in the palette of the map, such as "Rock_Type_00". */
  readonly material: string;
}

/** The box around all the triangles. */
export function meshBounds(elements: readonly MeshElement[]): Box {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { triangles } of elements) {
    for (let at = 0; at < triangles.length; at += 3) {
      for (const axis of AXIS_INDEXES) {
        const value = triangles[at + axis] ?? 0;
        low[axis] = Math.min(low[axis], value);
        high[axis] = Math.max(high[axis], value);
      }
    }
  }
  if (!Number.isFinite(low[0])) {
    throw new Error("A piece made from models needs at least one triangle.");
  }
  return { low, high };
}
