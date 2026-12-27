/**
 * The simple shapes of the objects that have no model and no piece, such as the area where DK dies, or a ball of
 * ground.
 */

import type { SceneObject } from "./mapTypes.ts";

export type ShapeKind = "cube" | "sphere" | "cylinder";

export interface SimpleShape {
  readonly kind: ShapeKind;
  /** Its size on each axis before the object stretches it, in metres. */
  readonly size: number;
  /**
   * Which point of the shape is at the position of the object: its centre, the middle of its bottom, or the middle of
   * its top.
   */
  readonly origin: "center" | "bottom" | "top";
}

/** An area of the game has a size of 10 m when its stretch is 1. */
const AREA_SIZE = 10;
/** The stretch of a shape of ground is its radius, so its size is 2 m when its stretch is 1. */
const GROUND_SHAPE_SIZE = 2;

/** Null: the object has a piece, or nothing says its shape. */
export function simpleShapeOf({ list, pieceGeometry, fields }: Pick<SceneObject, "list" | "pieceGeometry" | "fields">): SimpleShape | null {
  if (pieceGeometry !== null) {
    return null;
  }
  // Only the shapes of ground have this field.
  const groundShape = fields["SdfType"];
  if (typeof groundShape === "string") {
    return { kind: kindOf(groundShape), size: GROUND_SHAPE_SIZE, origin: "center" };
  }
  // The name of the model of an area says its shape and its origin: "AreaCylinderBottom".
  const model = fields["ModelName"];
  if (typeof model === "string" && model.startsWith("Area")) {
    return { kind: kindOf(model), size: AREA_SIZE, origin: originOf(model) };
  }
  return list === "AreaList" ? { kind: "cube", size: AREA_SIZE, origin: "bottom" } : null;
}

/** The shapes that Kongrade does not draw exactly are drawn as the nearest one that it has. */
function kindOf(name: string): ShapeKind {
  if (/Sphere|Octahedron/.test(name)) {
    return "sphere";
  }
  return /Cylinder|Cone|Prism/.test(name) ? "cylinder" : "cube";
}

function originOf(model: string): SimpleShape["origin"] {
  if (model.includes("Center")) {
    return "center";
  }
  return model.includes("Top") ? "top" : "bottom";
}
