/**
 * The ground of a level as the window draws it: triangles, material by material.
 */

import type { Vector3 } from "../../geometry/vector3.ts";
import type { TriangleMesh } from "../mesh/surfaceNet.ts";

/** The part of a field that has one material. The positions start from the corner of the field. */
export interface VoxelFieldPart extends TriangleMesh {
  readonly material: string;
}

/** A field is a box of ground that the game computed in advance. */
export interface VoxelFieldMesh {
  readonly id: string;
  readonly position: Vector3;
  readonly rotation: Vector3;
  /** In metres. */
  readonly size: Vector3;
  readonly parts: readonly VoxelFieldPart[];
  /** How many cells became one along each axis. 1 when all the cells are there. */
  readonly reduction: number;
  /** Why the field cannot be drawn. Null when it can. */
  readonly problem: string | null;
}
