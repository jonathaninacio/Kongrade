/**
 * Boxes and upright cylinders, turned into voxel cells. A patch can say that a piece is made of them, without any file
 * of a 3D model.
 */

import { cellsFromSignedDistance, type VoxelCells } from "../formats/vgeob.ts";
import { type Box, boxAroundBoxes } from "../geometry/box.ts";
import { type Vector3, vectorFrom } from "../geometry/vector3.ts";
import { cellCountOf, checkGridSize, forEachSampleNear, makeGridAround, type VoxelGrid } from "./voxelGrid.ts";
import type { VoxelPiece } from "./voxelPiece.ts";

/** A box with its sides along the axes. */
export interface BoxShape {
  readonly shape: "box";
  readonly minimum: Vector3;
  readonly maximum: Vector3;
  /** The place of its material in the palette of the map, such as "Rock_Type_00". */
  readonly material: string;
}

/** An upright cylinder or tube. */
export interface CylinderShape {
  readonly shape: "cylinder";
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly height: number;
  readonly radius: number;
  /** The radius of the hole of a tube. A cylinder without a hole has 0. */
  readonly innerRadius: number;
  readonly material: string;
}

export type Shape = BoxShape | CylinderShape;

/** The box around a shape. */
export function boundsOf(shape: Shape): Box {
  if (shape.shape === "box") {
    return { low: shape.minimum, high: shape.maximum };
  }
  const { centerX, centerZ, baseY, height, radius } = shape;
  return { low: [centerX - radius, baseY, centerZ - radius], high: [centerX + radius, baseY + height, centerZ + radius] };
}

/** How far a point is from the surface of a shape. The distance is less than 0 inside the shape. */
export function distanceToShape(point: Vector3, shape: Shape): number {
  return shape.shape === "box" ? distanceToBox(point, shape) : distanceToCylinder(point, shape);
}

function distanceToBox(point: Vector3, { minimum, maximum }: BoxShape): number {
  const [x, y, z] = vectorFrom((axis) => {
    const middle = (minimum[axis] + maximum[axis]) / 2;
    return Math.abs(point[axis] - middle) - (maximum[axis] - minimum[axis]) / 2;
  });
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0);
}

function distanceToCylinder([x, y, z]: Vector3, { centerX, centerZ, baseY, height, radius, innerRadius }: CylinderShape): number {
  const fromAxis = Math.hypot(x - centerX, z - centerZ);
  // The wall of a tube goes from the inner radius to the radius. A cylinder without a hole has no surface around its
  // axis.
  const across = innerRadius > 0 ? Math.abs(fromAxis - (radius + innerRadius) / 2) - (radius - innerRadius) / 2 : fromAxis - radius;
  const halfHeight = height / 2;
  const along = Math.abs(y - (baseY + halfHeight)) - halfHeight;
  return Math.hypot(Math.max(across, 0), Math.max(along, 0)) + Math.min(Math.max(across, along), 0);
}

/** Makes a piece from shapes. The shapes that have the same material are joined. */
export function buildShapedPiece(shapes: readonly Shape[], cellSize: number): VoxelPiece {
  if (shapes.length === 0) {
    throw new Error("A piece needs at least one shape.");
  }
  const grid = makeGridAround(boxAroundBoxes(shapes.map(boundsOf)), cellSize);
  const materials = [...new Set(shapes.map(({ material }) => material))].sort();
  checkGridSize(grid, materials.length);
  const cellsOf = (material: string): VoxelCells => cellsOfShapes(shapes.filter((shape) => shape.material === material), grid);
  return { grid, cellsByMaterial: new Map(materials.map((material) => [material, cellsOf(material)])) };
}

/** Each shape is only measured around its own box. Farther, all its cells are empty. */
function cellsOfShapes(shapes: readonly Shape[], grid: VoxelGrid): VoxelCells {
  const distances = new Float64Array(cellCountOf(grid)).fill(Infinity);
  for (const shape of shapes) {
    forEachSampleNear(grid, boundsOf(shape), (index, point) => {
      distances[index] = Math.min(distances[index] ?? Infinity, distanceToShape(point, shape));
    });
  }
  return cellsFromSignedDistance(distances, grid.cellSize);
}
