/**
 * The terrain that the shapes of the voxel list make (the "area" mode): each shape that adds matter (CubeWrite,
 * SphereWrite, CylinderWrite…: role "add") becomes a density grid of its own, in its material; the shapes that take
 * matter away (CubeErase, SphereDig…: role "dig") dig the ones they overlap; then each grid is meshed by surface nets,
 * as the pieces are. The editor draws the result as terrain (not clickable): some worlds, such as Ground, build most
 * of their ground this way.
 *
 * Shapes: a unit cube, sphere or cylinder of `size` across (2 for the "SdfType" shapes), stretched by the element's
 * scale, with its origin at its centre, bottom or top (editor/viewer/editModes.ts, `simpleShapeOf`). The grid is in the
 * element's own frame, stretched already: its placement keeps the element's position and rotation, with a scale of 1.
 *
 * Not taken into account yet (unknown): the order of writes and erases (their "Priority"), and the pieces that erase
 * shapes may dig too.
 */

import { simpleShapeOf, terrainToolRole, type ShapeKind } from "./editModes.ts";
import type { SceneObject } from "./sceneData.ts";
import { boundsOverlap, carveGrid, placedBounds, type Eraser, type Placement } from "../../core/voxel/carve.ts";
import { slotNameOf } from "../../core/voxel/materialChange.ts";
import { buildSurfaceNet, type DensityGrid } from "../../core/voxel/voxelMesh.ts";
import type { Vector3 } from "../../core/voxel/voxelGrid.ts";

/** The finest distance between two samples, in metres, and the most samples one shape keeps. */
const FINEST_STEP = 0.5;
const MAX_SAMPLES = 1_000_000;
/** Empty samples around a shape, so that its surface closes. */
const PADDING = 2;

/** The mesh of the matter one shape adds, in its own frame (place it at the element's position and rotation). */
export interface ModifierTerrainPart {
  readonly objectId: string;
  /** The material slot, as the pieces name theirs ("Rock_Type_00"). */
  readonly slot: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

interface AreaShape {
  readonly kind: ShapeKind;
  /** Half its size on each axis, in metres. */
  readonly half: Vector3;
  /** Where its middle is in its frame (its origin may be its bottom or its top). */
  readonly centerY: number;
  readonly placement: Placement;
}

function shapeOf(object: SceneObject): AreaShape | null {
  const shape = simpleShapeOf(object);
  if (shape === null) {
    return null;
  }
  const half = object.scale.map((scale) => Math.abs(scale) * shape.size * 0.5) as unknown as Vector3;
  const centerY = shape.origin === "bottom" ? half[1] : shape.origin === "top" ? -half[1] : 0;
  return { kind: shape.kind, half, centerY, placement: { position: object.position, rotation: object.rotation, scale: [1, 1, 1] } };
}

/** How far a point (in the shape's frame) is outside the shape (negative inside), in metres, roughly for ellipses. */
function distanceOutside(shape: AreaShape, x: number, y: number, z: number): number {
  const [hx, hy, hz] = shape.half;
  const dy = y - shape.centerY;
  if (shape.kind === "sphere") {
    const scaled = Math.hypot(x / hx, dy / hy, z / hz);
    return (scaled - 1) * Math.min(hx, hy, hz);
  }
  if (shape.kind === "cylinder") {
    const radial = (Math.hypot(x / hx, z / hz) - 1) * Math.min(hx, hz);
    return Math.max(radial, Math.abs(dy) - hy);
  }
  const qx = Math.abs(x) - hx;
  const qy = Math.abs(dy) - hy;
  const qz = Math.abs(z) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
}

/** The shape as a density grid in its own frame (1 inside, 0 outside, a soft step of one sample at its surface). */
function densityOf(shape: AreaShape): DensityGrid {
  const [hx, hy, hz] = shape.half;
  const volume = 8 * hx * hy * hz;
  const step = Math.max(FINEST_STEP, Math.cbrt(volume / MAX_SAMPLES));
  const counts = [hx, hy, hz].map((half) => Math.ceil((2 * half) / step) + 1 + 2 * PADDING);
  const size = counts as unknown as Vector3;
  const origin: Vector3 = [-hx - PADDING * step, shape.centerY - hy - PADDING * step, -hz - PADDING * step];
  const values = new Float32Array(size[0] * size[1] * size[2]);
  for (let k = 0; k < size[2]; k++) {
    for (let j = 0; j < size[1]; j++) {
      for (let i = 0; i < size[0]; i++) {
        const distance = distanceOutside(shape, origin[0] + i * step, origin[1] + j * step, origin[2] + k * step);
        values[(k * size[1] + j) * size[0] + i] = Math.min(1, Math.max(0, 0.5 - distance / step));
      }
    }
  }
  return { size, values, origin, step };
}

function slotOf(object: SceneObject): string | null {
  const type = object.fields["MaterialType"];
  const slotField = object.fields["MaterialTypeSlotId"];
  const slot = typeof slotField === "object" && slotField !== null && !Array.isArray(slotField) ? (slotField as Record<string, unknown>)["$i32"] : slotField;
  return typeof type === "string" && type !== "Invalid" ? slotNameOf({ type, slot: typeof slot === "number" ? slot : 0 }) : null;
}

function adds(object: SceneObject): boolean {
  return object.list === "VoxelObjList" && object.pieceGeometry === null && (terrainToolRole(object) === "add" || /Write$/.test(object.className));
}

function digs(object: SceneObject): boolean {
  return object.list === "VoxelObjList" && object.pieceGeometry === null && (terrainToolRole(object) === "dig" || /(Erase|Dig)$/.test(object.className));
}

export function buildModifierTerrain(objects: readonly SceneObject[]): ModifierTerrainPart[] {
  const erasers = objects
    .filter(digs)
    .map((object) => shapeOf(object))
    .filter((shape): shape is AreaShape => shape !== null)
    .map((shape) => {
      const grid = densityOf(shape);
      return { eraser: { grids: [grid], placement: shape.placement } satisfies Eraser, bounds: placedBounds(grid, shape.placement) };
    });
  const parts: ModifierTerrainPart[] = [];
  for (const object of objects.filter(adds)) {
    const shape = shapeOf(object);
    const slot = slotOf(object);
    if (shape === null || slot === null) {
      continue;
    }
    const grid = densityOf(shape);
    const bounds = placedBounds(grid, shape.placement);
    const digging = erasers.filter((entry) => boundsOverlap(bounds, entry.bounds)).map((entry) => entry.eraser);
    const mesh = buildSurfaceNet(digging.length === 0 ? grid : carveGrid(grid, shape.placement, digging));
    if (mesh.indices.length > 0) {
      parts.push({ objectId: object.id, slot, positions: mesh.positions, indices: mesh.indices });
    }
  }
  return parts;
}
