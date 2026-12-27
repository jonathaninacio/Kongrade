/**
 * The rails that a minecart follows: some nodes, and the curves that go from one to another.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";

/** A part of the rails, between two nodes. It is a cubic Bézier curve. */
export interface RailEdge {
  /** The places of its two nodes in the list of the nodes. */
  readonly from: number;
  readonly to: number;
  /** The two points that give its form to the curve. */
  readonly controls: readonly [Vector3, Vector3];
}

export interface RailGraph {
  readonly nodes: readonly Vector3[];
  readonly edges: readonly RailEdge[];
  /** The nodes where the rails split or join, by their place in the list of the nodes. */
  readonly junctions: readonly number[];
  readonly stations: readonly Vector3[];
}
