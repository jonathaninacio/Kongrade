/**
 * Checks that a model is closed. A model with a hole has no inside, so it cannot be made of voxels.
 */

import { TRIANGLE_SIZE } from "./meshElement.ts";

/** Corners that are the same with this many decimals are one corner. */
const CORNER_DECIMALS = 5;

/** How many sides do not belong to exactly two triangles. A closed model has none. */
export function openEdgeCount(triangles: Float32Array): number {
  const corners = new Map<string, number>();
  const cornerAt = (at: number): number => {
    const key = [0, 1, 2].map((axis) => (triangles[at + axis] ?? 0).toFixed(CORNER_DECIMALS)).join();
    const corner = corners.get(key) ?? corners.size;
    corners.set(key, corner);
    return corner;
  };
  const trianglesBySide = new Map<string, number>();
  const addSide = (from: number, to: number): void => {
    const key = from < to ? `${from}:${to}` : `${to}:${from}`;
    trianglesBySide.set(key, (trianglesBySide.get(key) ?? 0) + 1);
  };
  for (let at = 0; at < triangles.length; at += TRIANGLE_SIZE) {
    const [a, b, c] = [cornerAt(at), cornerAt(at + 3), cornerAt(at + 6)];
    addSide(a, b);
    addSide(b, c);
    addSide(c, a);
  }
  return [...trianglesBySide.values()].filter((count) => count !== 2).length;
}
