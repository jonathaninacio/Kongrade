/**
 * The precomputed terrain of a scene as the window receives it (voxelConst.ts reads it). Plain data, without
 * dependencies.
 */

import type { Vector3 } from "./voxelGrid.ts";

/** One material's part of a field's mesh, in the field's frame (from its corner). */
export interface VoxelFieldPart {
  readonly material: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

export interface VoxelFieldMesh {
  readonly id: string;
  readonly position: Vector3;
  readonly rotation: Vector3;
  /** The field's size in metres (its "Scale"); the mesh spans the cells, from (0, 0, 0). */
  readonly size: Vector3;
  readonly parts: readonly VoxelFieldPart[];
  /** How many cells were averaged along each axis (1: all). */
  readonly reduction: number;
  readonly problem: string | null;
}

