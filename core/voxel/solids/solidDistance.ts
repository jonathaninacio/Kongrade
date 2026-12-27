/**
 * How far a point is from the surface of a block. The distance is less than 0 inside the block.
 *
 * The distances of a stretched sphere or cylinder are not exact, and neither are the ones outside a cone, a pyramid or
 * a wedge. They are good enough to know where the surface is between two samples.
 */

import { type Affine, affineOf, applyAffine, invertAffine } from "../../geometry/affine.ts";
import { type Box, boxAround, cornersOf } from "../../geometry/box.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { meshBounds, type MeshElement } from "../models/meshElement.ts";
import { reliefNoise } from "./solidNoise.ts";
import { RING_HOLE, type Solid, type SolidForm, type SolidRelief } from "./solidTypes.ts";

/** What a form needs besides the point. `half` is the half of its size along each axis. */
interface FormSize {
  readonly half: Vector3;
  readonly rounding: number;
  readonly sides: number | undefined;
}

type FormDistance = (point: Vector3, size: FormSize) => number;

/** The distance to each form, in its own frame. */
const FORM_DISTANCES: Record<Exclude<SolidForm, "model">, FormDistance> = {
  cube: distanceToCube,
  sphere: distanceToSphere,
  cylinder: distanceToCylinder,
  cone: distanceToCone,
  pyramid: distanceToPyramid,
  wedge: distanceToWedge,
  ring: distanceToRing,
};

/** The parts of a block whose form is a model. */
export function meshOf({ mesh }: Solid): readonly MeshElement[] {
  if (mesh === undefined || mesh.length === 0) {
    throw new Error("A model solid needs its model's triangles.");
  }
  return mesh;
}

/**
 * The change from the frame of the block to the frame of the piece. A block is not stretched here: its form has its
 * size.
 */
function toPieceOf({ center, rotation }: Solid): Affine {
  return affineOf({ position: center, rotation, scale: [1, 1, 1] });
}

/** The box around a block, in the frame of the piece. */
export function solidBounds(solid: Solid): Box {
  const toPiece = toPieceOf(solid);
  return boxAround(cornersOf(ownBox(solid)).map((corner) => applyAffine(toPiece, corner)));
}

/** The box around a block, in its own frame. */
function ownBox(solid: Solid): Box {
  if (solid.form === "model") {
    const { low, high } = meshBounds(meshOf(solid));
    const stretched = (corner: Vector3): Vector3 => mapVector(corner, (value, axis) => value * solid.size[axis]);
    return boxAround([stretched(low), stretched(high)]);
  }
  const bumps = solid.relief?.strength ?? 0;
  const high = mapVector(solid.size, (value) => value / 2 + bumps);
  return { low: mapVector(high, (value) => -value), high };
}

/**
 * Makes the function that measures a block. It takes a point of the piece. A model is measured in another way
 * (core/voxel/models/meshElement.ts).
 */
export function solidMeasure(solid: Solid): (point: Vector3) => number {
  if (solid.form === "model") {
    throw new Error("A model solid is measured on the piece's grid.");
  }
  const toSolid = invertAffine(toPieceOf(solid));
  const distanceTo = FORM_DISTANCES[solid.form];
  const size: FormSize = { half: mapVector(solid.size, (value) => value / 2), rounding: solid.rounding ?? 0, sides: solid.sides };
  const { relief } = solid;
  if (relief === undefined || relief.strength <= 0) {
    return (point) => distanceTo(applyAffine(toSolid, point), size);
  }
  return (point) => {
    const own = applyAffine(toSolid, point);
    // The noise goes from 0 to 1. Its middle is on the surface, so the bumps go in as much as out.
    const noise = 2 * reliefNoise(relief.noise, own, relief.size, relief.seed) - 1;
    return distanceTo(own, size) - relief.strength * reliefWeight(relief, own[1], size.half[1]) * noise;
  };
}

export function distanceToSolid(point: Vector3, solid: Solid): number {
  return solidMeasure(solid)(point);
}

/**
 * How strong the bumps are at a height of the block, from 0 to 1. With `lowerHalf`, they grow from the middle of the
 * block to its bottom.
 */
export function reliefWeight({ lowerHalf }: Pick<SolidRelief, "lowerHalf">, y: number, halfHeight: number): number {
  if (lowerHalf !== true) {
    return 1;
  }
  const depth = Math.min(1, Math.max(0, -y / halfHeight));
  return depth * depth * (3 - 2 * depth);
}

/**
 * The distance to a rectangle with round corners. `across` and `along` say how far the point is from its sides, moved
 * in by the rounding.
 */
function distanceToRectangle(across: number, along: number, rounding: number): number {
  return Math.hypot(Math.max(across, 0), Math.max(along, 0)) + Math.min(Math.max(across, along), 0) - rounding;
}

function distanceToCube(point: Vector3, { half, rounding }: FormSize): number {
  const round = Math.min(rounding, ...half);
  const [x, y, z] = mapVector(point, (value, axis) => Math.abs(value) - half[axis] + round);
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - round;
}

function distanceToSphere([x, y, z]: Vector3, { half: [halfX, halfY, halfZ] }: FormSize): number {
  const fromCenter = Math.hypot(x / halfX, y / halfY, z / halfZ);
  const slope = Math.hypot(x / (halfX * halfX), y / (halfY * halfY), z / (halfZ * halfZ));
  return slope === 0 ? -Math.min(halfX, halfY, halfZ) : (fromCenter * (fromCenter - 1)) / slope;
}

/** An upright cylinder. When it has sides, one of its edges is towards +Z. */
function distanceToCylinder([x, y, z]: Vector3, { half: [halfX, halfY, halfZ], rounding, sides }: FormSize): number {
  const round = Math.min(rounding, halfX, halfY, halfZ);
  const fromAxis = Math.hypot(x / halfX, z / halfZ);
  const outwards = sides === undefined ? fromAxis : distanceThroughSide(fromAxis, Math.atan2(x / halfX, z / halfZ), sides);
  return distanceToRectangle((outwards - 1) * Math.min(halfX, halfZ) + round, Math.abs(y) - halfY + round, round);
}

/**
 * How far a point is from the axis of a cylinder that has flat sides. It is 1 on each side. `angle` is the direction of
 * the point.
 */
function distanceThroughSide(fromAxis: number, angle: number, sides: number): number {
  const sideAngle = (2 * Math.PI) / sides;
  const fromMiddleOfSide = angle - sideAngle * Math.floor(angle / sideAngle) - sideAngle / 2;
  return (fromAxis * Math.cos(fromMiddleOfSide)) / Math.cos(Math.PI / sides);
}

/**
 * The distance to a slope that goes from the bottom, `width` away from the axis, to the tip. `out` is how far the point
 * is from the axis.
 */
function distanceToSlope(out: number, y: number, width: number, halfHeight: number): number {
  return (2 * halfHeight * out + width * (y - halfHeight)) / Math.hypot(2 * halfHeight, width);
}

function distanceToCone([x, y, z]: Vector3, { half: [halfX, halfY, halfZ] }: FormSize): number {
  const width = Math.min(halfX, halfZ);
  return Math.max(distanceToSlope(Math.hypot(x / halfX, z / halfZ) * width, y, width, halfY), -y - halfY);
}

function distanceToPyramid([x, y, z]: Vector3, { half: [halfX, halfY, halfZ] }: FormSize): number {
  return Math.max(distanceToSlope(Math.abs(x), y, halfX, halfY), distanceToSlope(Math.abs(z), y, halfZ, halfY), -y - halfY);
}

/** The slope of a wedge goes through its middle, from the top of its back to the bottom of its front. */
function distanceToWedge([x, y, z]: Vector3, { half: [halfX, halfY, halfZ] }: FormSize): number {
  const toSlope = (halfZ * y + halfY * z) / Math.hypot(halfY, halfZ);
  return Math.max(toSlope, Math.abs(x) - halfX, -y - halfY, -z - halfZ);
}

/** The wall of a ring is a rectangle that goes around its hole. */
function distanceToRing([x, y, z]: Vector3, { half: [halfX, halfY, halfZ], rounding }: FormSize): number {
  const width = Math.min(halfX, halfZ);
  const halfWall = ((1 - RING_HOLE) / 2) * width;
  const middleOfWall = ((1 + RING_HOLE) / 2) * width;
  const round = Math.min(rounding, halfWall, halfY);
  const fromMiddle = Math.abs(Math.hypot(x / halfX, z / halfZ) * width - middleOfWall);
  return distanceToRectangle(fromMiddle - halfWall + round, Math.abs(y) - halfY + round, round);
}
