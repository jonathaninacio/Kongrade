/**
 * Simple shapes (boxes and vertical cylinders) turned into voxel cells, without any 3D model file.
 *
 * A patch can describe a piece with shapes, and the patcher builds the voxel data on the player's computer. The idea:
 * for each grid sample, compute the signed distance to the shape (negative inside, positive outside), with an exact
 * formula for each shape. Several shapes of the same material are joined (the union of shapes is the smallest
 * distance). Then the distances become cells (`cellsFromSignedDistance`).
 */

import { cellsFromSignedDistance, type VoxelCells } from "../formats/vgeob.ts";
import { cellCountOf, checkGridSize, makeGridAround, mapVector, samplePosition, type Vector3, type VoxelGrid } from "./voxelGrid.ts";

/** A box with its sides along the axes, from `minimum` to `maximum` (in the piece's own frame). */
export interface BoxShape {
  readonly shape: "box";
  readonly minimum: Vector3;
  readonly maximum: Vector3;
  /** A material slot of the map's material preset, for example "Rock_Type_00". */
  readonly material: string;
}

/**
 * A vertical cylinder: its axis at (centerX, centerZ), from baseY to baseY + height. With an inner radius above 0 it is
 * a tube (a hollow cylinder): only what is between `innerRadius` and `radius` from the axis is full.
 */
export interface CylinderShape {
  readonly shape: "cylinder";
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly height: number;
  readonly radius: number;
  /** 0 for a solid cylinder. */
  readonly innerRadius: number;
  readonly material: string;
}

export type Shape = BoxShape | CylinderShape;

/** The box that holds a shape. */
export function boundsOf(shape: Shape): { minimum: Vector3; maximum: Vector3 } {
  if (shape.shape === "box") {
    return { minimum: shape.minimum, maximum: shape.maximum };
  }
  return {
    minimum: [shape.centerX - shape.radius, shape.baseY, shape.centerZ - shape.radius],
    maximum: [shape.centerX + shape.radius, shape.baseY + shape.height, shape.centerZ + shape.radius],
  };
}

/** Exact signed distance from a point to a box (negative inside). */
function distanceToBox(point: Vector3, shape: BoxShape): number {
  const outside: number[] = [];
  let insideMost = Number.NEGATIVE_INFINITY;
  for (let axis = 0; axis < 3; axis++) {
    const center = ((shape.minimum[axis] ?? 0) + (shape.maximum[axis] ?? 0)) / 2;
    const half = ((shape.maximum[axis] ?? 0) - (shape.minimum[axis] ?? 0)) / 2;
    const offset = Math.abs((point[axis] ?? 0) - center) - half;
    outside.push(Math.max(offset, 0));
    insideMost = Math.max(insideMost, offset);
  }
  return Math.hypot(...outside) + Math.min(insideMost, 0);
}

/** Exact signed distance from a point to a vertical cylinder or tube (negative inside). */
function distanceToCylinder(point: Vector3, shape: CylinderShape): number {
  const fromAxis = Math.hypot(point[0] - shape.centerX, point[2] - shape.centerZ);
  // A tube's wall is the band from innerRadius to radius: its distance is the distance to the middle of the band, less
  // half its width. A solid cylinder keeps the plain formula (the band formula would put a surface on its axis).
  const radial =
    shape.innerRadius > 0
      ? Math.abs(fromAxis - (shape.radius + shape.innerRadius) / 2) - (shape.radius - shape.innerRadius) / 2
      : fromAxis - shape.radius;
  const halfHeight = shape.height / 2;
  const vertical = Math.abs(point[1] - (shape.baseY + halfHeight)) - halfHeight;
  return Math.hypot(Math.max(radial, 0), Math.max(vertical, 0)) + Math.min(Math.max(radial, vertical), 0);
}

export function distanceToShape(point: Vector3, shape: Shape): number {
  return shape.shape === "box" ? distanceToBox(point, shape) : distanceToCylinder(point, shape);
}

export interface ShapedPiece {
  readonly grid: VoxelGrid;
  /** The cells of each material, by material slot name. */
  readonly cellsByMaterial: ReadonlyMap<string, VoxelCells>;
}

/** The first and last sample index (on one axis) that can be closer than one cell to the range low..high. */
export function sampleRange(grid: VoxelGrid, axis: 0 | 1 | 2, low: number, high: number): [number, number] {
  const toIndex = (value: number): number => (value - grid.origin[axis]) / grid.cellSize;
  const first = Math.max(0, Math.floor(toIndex(low - grid.cellSize)) - 1);
  const last = Math.min(grid.size[axis] - 1, Math.ceil(toIndex(high + grid.cellSize)) + 1);
  return [first, last];
}

/**
 * Builds the cells of a piece made of shapes, on a grid of `cellSize` that holds all of them.
 *
 * Each shape is only measured near its own box: a sample more than one cell away from a shape's box is more than one
 * cell away from the shape, so that shape cannot change its cell (it would be empty anyway). Big pieces made of many
 * small shapes (a tube with rings) stay fast, and the result is the same as measuring every shape everywhere.
 */
export function buildShapedPiece(shapes: readonly Shape[], cellSize: number): ShapedPiece {
  if (shapes.length === 0) {
    throw new Error("A piece needs at least one shape.");
  }
  const bounds = shapes.map(boundsOf);
  const origin: Vector3 = [0, 0, 0];
  const minimum = mapVector(origin, (_, axis) => Math.min(...bounds.map((box) => box.minimum[axis])));
  const maximum = mapVector(origin, (_, axis) => Math.max(...bounds.map((box) => box.maximum[axis])));
  const grid = makeGridAround(minimum, maximum, cellSize);
  const materials = [...new Set(shapes.map((shape) => shape.material))].sort();
  checkGridSize(grid, materials.length);
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const material of materials) {
    const distances = new Float64Array(cellCountOf(grid)).fill(Number.POSITIVE_INFINITY);
    const [sizeX, sizeY] = grid.size;
    shapes.forEach((shape, shapeIndex) => {
      const box = bounds[shapeIndex];
      if (shape.material !== material || box === undefined) {
        return;
      }
      const [firstX, lastX] = sampleRange(grid, 0, box.minimum[0], box.maximum[0]);
      const [firstY, lastY] = sampleRange(grid, 1, box.minimum[1], box.maximum[1]);
      const [firstZ, lastZ] = sampleRange(grid, 2, box.minimum[2], box.maximum[2]);
      for (let z = firstZ; z <= lastZ; z++) {
        for (let y = firstY; y <= lastY; y++) {
          for (let x = firstX; x <= lastX; x++) {
            const index = x + sizeX * (y + sizeY * z);
            const distance = distanceToShape(samplePosition(grid, x, y, z), shape);
            if (distance < (distances[index] ?? Number.POSITIVE_INFINITY)) {
              distances[index] = distance;
            }
          }
        }
      }
    });
    cellsByMaterial.set(material, cellsFromSignedDistance(distances, cellSize));
  }
  return { grid, cellsByMaterial };
}
