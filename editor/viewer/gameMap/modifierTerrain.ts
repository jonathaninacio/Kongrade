/**
 * Makes the ground of the maps that have simple shapes in place of pieces: some shapes add ground, and others dig it.
 *
 * The user cannot click this ground. In the game, a shape can have a priority over another one. How it works is not
 * known, so here all the shapes that dig are applied after all the ones that add.
 */

import { numberOfField, textOfField } from "../../../core/formats/plainFields.ts";
import { placedBox, type Placement } from "../../../core/geometry/affine.ts";
import { boxesOverlap } from "../../../core/geometry/box.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { slotNameOf } from "../../../core/voxel/materials/materialChange.ts";
import { carveGrid } from "../../../core/voxel/mesh/carveGrid.ts";
import { type DensityGrid, gridBox, SURFACE_LEVEL } from "../../../core/voxel/mesh/densityGrid.ts";
import { buildSurfaceNet, type TriangleMesh } from "../../../core/voxel/mesh/surfaceNet.ts";
import type { SceneObject } from "./mapTypes.ts";
import { type ShapeKind, type SimpleShape, simpleShapeOf } from "./simpleShape.ts";
import { addsGround, digsGround } from "./terrainTools.ts";

/** The smallest distance between two samples, in metres. A large shape has a larger one. */
const FINEST_STEP = 0.5;
const MOST_SAMPLES = 1_000_000;
/** The empty samples on each side of a shape. Without them, its surface would be open. */
const PADDING = 2;

/** The ground that a shape adds. Its triangles are in the frame of the shape, before it is moved and turned. */
export interface ModifierTerrainPart extends TriangleMesh {
  readonly objectId: string;
  /** Its material, such as "Rock_Type_00". */
  readonly slot: string;
}

/** A shape that is already stretched. */
interface GroundShape {
  readonly kind: ShapeKind;
  /** The half of its size, in metres. */
  readonly half: Vector3;
  /** How high its centre is above its origin, in metres. */
  readonly centerY: number;
}

/** A shape as a grid of samples, in the map. */
interface PlacedShape {
  readonly object: SceneObject;
  readonly grid: DensityGrid;
  readonly placement: Placement;
}

export function buildModifierTerrain(objects: readonly SceneObject[]): ModifierTerrainPart[] {
  const digging = placedShapesOf(objects.filter(digsGround)).map(({ grid, placement }) => ({
    grids: [grid],
    placement,
    box: placedBox(gridBox(grid), placement),
  }));
  const adding = objects.filter((object) => addsGround(object) && slotOf(object) !== null);
  return placedShapesOf(adding).flatMap(({ object, grid, placement }) => {
    const box = placedBox(gridBox(grid), placement);
    const erasers = digging.filter((eraser) => boxesOverlap(box, eraser.box));
    const mesh = buildSurfaceNet(erasers.length === 0 ? grid : carveGrid(grid, placement, erasers));
    const slot = slotOf(object);
    return slot === null || mesh.indices.length === 0 ? [] : [{ objectId: object.id, slot, ...mesh }];
  });
}

/** The material of the ground that a shape adds. Null: it does not say one. */
function slotOf({ fields }: SceneObject): string | null {
  const type = textOfField(fields, "MaterialType");
  return type === null || type === "Invalid" ? null : slotNameOf({ type, slot: numberOfField(fields, "MaterialTypeSlotId") ?? 0 });
}

function placedShapesOf(objects: readonly SceneObject[]): PlacedShape[] {
  return objects.flatMap((object) => {
    const shape = simpleShapeOf(object);
    const { position, rotation, scale } = object;
    // The samples of the grid are already stretched.
    return shape === null ? [] : [{ object, grid: gridOf(stretched(shape, scale)), placement: { position, rotation, scale: [1, 1, 1] } }];
  });
}

function stretched({ kind, size, origin }: SimpleShape, scale: Vector3): GroundShape {
  const half = mapVector(scale, (value) => Math.abs(value) * size * 0.5);
  const centerY = { center: 0, bottom: half[1], top: -half[1] }[origin];
  return { kind, half, centerY };
}

/**
 * The samples of a shape: 1 inside, 0 outside. They change from one to the other over one step, so its surface is
 * smooth.
 */
function gridOf(shape: GroundShape): DensityGrid {
  const { half, centerY } = shape;
  const volume = 8 * half[0] * half[1] * half[2];
  const step = Math.max(FINEST_STEP, Math.cbrt(volume / MOST_SAMPLES));
  const size = mapVector(half, (value) => Math.ceil((2 * value) / step) + 1 + 2 * PADDING);
  const origin: Vector3 = [-half[0] - PADDING * step, centerY - half[1] - PADDING * step, -half[2] - PADDING * step];
  const values = new Float32Array(size[0] * size[1] * size[2]);
  let index = 0;
  for (let z = 0; z < size[2]; z++) {
    for (let y = 0; y < size[1]; y++) {
      for (let x = 0; x < size[0]; x++, index++) {
        const distance = distanceTo(shape, origin[0] + x * step, origin[1] + y * step - centerY, origin[2] + z * step);
        values[index] = Math.min(1, Math.max(0, SURFACE_LEVEL - distance / step));
      }
    }
  }
  return { size, values, origin, step };
}

/**
 * How far a point is from a shape, in metres. It is negative inside. The point is given from the centre of the shape.
 * For a ball that is stretched, it is not exact.
 */
function distanceTo({ kind, half: [halfX, halfY, halfZ] }: GroundShape, x: number, y: number, z: number): number {
  switch (kind) {
    case "sphere":
      return (Math.hypot(x / halfX, y / halfY, z / halfZ) - 1) * Math.min(halfX, halfY, halfZ);
    case "cylinder": {
      const toSide = (Math.hypot(x / halfX, z / halfZ) - 1) * Math.min(halfX, halfZ);
      return Math.max(toSide, Math.abs(y) - halfY);
    }
    case "cube": {
      const outX = Math.abs(x) - halfX;
      const outY = Math.abs(y) - halfY;
      const outZ = Math.abs(z) - halfZ;
      return Math.hypot(Math.max(outX, 0), Math.max(outY, 0), Math.max(outZ, 0)) + Math.min(Math.max(outX, outY, outZ), 0);
    }
  }
}
