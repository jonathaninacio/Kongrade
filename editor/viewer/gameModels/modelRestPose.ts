/**
 * Puts a 3D model of the game in its rest pose, or in a pose of an animation, ready to be drawn.
 *
 * In the file, the points of a shape can be in the frame of a bone of the skeleton. How many bones a point follows says
 * where it is:
 *
 *   - 0: the whole shape follows one bone, and its points are in the frame of this bone;
 *   - 1: each point follows a bone of its own, and is in the frame of this bone. The point has the number of a matrix,
 *     and the skeleton says which bone has this matrix;
 *   - 2 or more: at rest, the points are already where they must be. An animation moves them (`bonePull.ts`).
 */

import type { BfresModel, BfresShape, BfresSkeleton } from "../../../core/formats/bfres/modelTypes.ts";
import { boneWorldMatrices, type Matrix4 } from "../../../core/formats/bfres/restPose.ts";
import { readVertexAttribute } from "../../../core/formats/bfres/vertexAttributes.ts";
import { type BonePull, bonePull, type MatrixOfPoint, SEVERAL_BONES } from "./bonePull.ts";

/** The points of a shape. All are in the frame of the model. */
export interface ShapePoints {
  /** Three numbers for each point. */
  readonly positions: Float32Array;
  /**
   * The direction of the surface at each point: three numbers, of length 1 together. Null: the shape does not say it.
   */
  readonly normals: Float32Array | null;
}

export interface ModelShapeMesh extends ShapePoints {
  readonly shapeName: string;
  readonly materialIndex: number;
  /** Two numbers for each point. Null: the shape does not say them. */
  readonly textureCoordinates: Float32Array | null;
  /** Three points for each triangle. */
  readonly indices: Uint32Array;
}

/** The names that the game gives to what it says of each point. */
const ATTRIBUTES = { position: "_p0", normal: "_n0", textureCoordinates: "_u0", matrix: "_i0" } as const;

/** `level` is the level of detail. 0 has the most details. A shape with fewer levels gives its last one. */
export function modelRestPose(model: BfresModel, level = 0): ModelShapeMesh[] {
  return shapesInPose(model, boneWorldMatrices(model.skeleton), null, level);
}

/** `bones` has the matrix of each bone during the pose, in the frame of the model (`skeletonMotion.ts`). */
export function modelInPose(model: BfresModel, bones: readonly Matrix4[], level = 0): ModelShapeMesh[] {
  return shapesInPose(model, bones, bonePull(model.skeleton, bones), level);
}

/** `pull` moves the points that follow several bones. Null: the model is at rest, and they stay where they are. */
function shapesInPose({ shapes, skeleton }: BfresModel, bones: readonly Matrix4[], pull: BonePull | null, level: number): ModelShapeMesh[] {
  return shapes.map((shape) => {
    const mesh = shape.meshes[Math.min(level, shape.meshes.length - 1)];
    const positions = readPoints(shape, ATTRIBUTES.position, 3);
    if (mesh === undefined || positions === null) {
      throw new Error(`Shape "${shape.name}" has no triangles or no positions.`);
    }
    const points = { positions, normals: readPoints(shape, ATTRIBUTES.normal, 3) };
    const matrixOf = shape.vertexSkinCount >= SEVERAL_BONES ? (pull?.(shape) ?? null) : matrixOfPoints(shape, skeleton, bones);
    return {
      shapeName: shape.name,
      materialIndex: shape.materialIndex,
      ...(matrixOf === null ? withUnitNormals(points) : placedPoints(points, matrixOf)),
      textureCoordinates: readPoints(shape, ATTRIBUTES.textureCoordinates, 2),
      indices: mesh.indices,
    };
  });
}

/** The first `count` numbers of an attribute, for each point. Null: the shape does not have it. */
function readPoints(shape: BfresShape, name: string, count: number): Float32Array | null {
  const attribute = shape.attributes.find((candidate) => candidate.name === name);
  if (attribute === undefined || attribute.format.componentCount < count) {
    return null;
  }
  const { componentCount } = attribute.format;
  const values = readVertexAttribute(attribute, shape.vertexCount);
  const points = new Float32Array(shape.vertexCount * count);
  for (let point = 0; point < shape.vertexCount; point++) {
    for (let at = 0; at < count; at++) {
      points[point * count + at] = values[point * componentCount + at] ?? 0;
    }
  }
  return points;
}

/** For a shape whose points each follow one bone. */
function matrixOfPoints(shape: BfresShape, skeleton: BfresSkeleton, worlds: readonly Matrix4[]): MatrixOfPoint {
  if (shape.vertexSkinCount === 0) {
    const world = worlds[shape.boneIndex];
    if (world === undefined) {
      throw new Error(`Shape "${shape.name}" follows bone ${shape.boneIndex}, but the skeleton has ${worlds.length}.`);
    }
    return () => world;
  }
  const matrixNumbers = readPoints(shape, ATTRIBUTES.matrix, 1);
  if (matrixNumbers === null) {
    throw new Error(`Shape "${shape.name}" has one bone per vertex but no "${ATTRIBUTES.matrix}" attribute.`);
  }
  return (point) => {
    const matrixNumber = matrixNumbers[point] ?? -1;
    const world = worlds[skeleton.matrixToBone[matrixNumber] ?? -1];
    if (world === undefined) {
      throw new Error(`Shape "${shape.name}": vertex ${point} uses skin matrix ${matrixNumber}, which has no bone.`);
    }
    return world;
  };
}

/** The points where a matrix puts them. */
export function movedPoints(points: ShapePoints, matrix: Matrix4): ShapePoints {
  return placedPoints(points, () => matrix);
}

function placedPoints({ positions, normals }: ShapePoints, matrixOf: MatrixOfPoint): ShapePoints {
  const moved = new Float32Array(positions.length);
  const turned = normals === null ? null : new Float32Array(normals.length);
  for (let point = 0, at = 0; at + 2 < positions.length; point++, at += 3) {
    const matrix = matrixOf(point);
    placeAt(moved, positions, at, matrix, 1);
    if (turned !== null && normals !== null) {
      placeAt(turned, normals, at, matrix, 0);
    }
  }
  return withUnitNormals({ positions: moved, normals: turned });
}

/** Writes one point. `move` is 1 for a place. It is 0 for a direction, which only turns and stretches. */
function placeAt(target: Float32Array, points: Float32Array, at: number, matrix: Matrix4, move: 0 | 1): void {
  const x = points[at] ?? 0;
  const y = points[at + 1] ?? 0;
  const z = points[at + 2] ?? 0;
  for (let axis = 0; axis < 3; axis++) {
    target[at + axis] = (matrix[axis] ?? 0) * x + (matrix[axis + 4] ?? 0) * y + (matrix[axis + 8] ?? 0) * z + (matrix[axis + 12] ?? 0) * move;
  }
}

/** Gives the length 1 to each normal. */
function withUnitNormals({ positions, normals }: ShapePoints): ShapePoints {
  if (normals === null) {
    return { positions, normals };
  }
  const units = new Float32Array(normals);
  for (let at = 0; at < units.length; at += 3) {
    const length = Math.hypot(units[at] ?? 0, units[at + 1] ?? 0, units[at + 2] ?? 0);
    if (length > 0) {
      for (let axis = at; axis < at + 3; axis++) {
        units[axis] = (units[axis] ?? 0) / length;
      }
    }
  }
  return { positions, normals: units };
}

/**
 * Tells which shapes are shown. A shape is hidden when its bone is hidden, or a parent of this bone. There is one
 * answer for each shape.
 */
export function visibleShapes({ shapes, skeleton }: BfresModel, hiddenBones: ReadonlySet<string>): boolean[] {
  const isShown = (boneIndex: number): boolean => {
    let bone = skeleton.bones[boneIndex];
    for (let step = 0; bone !== undefined && step <= skeleton.bones.length; step++) {
      if (hiddenBones.has(bone.name)) {
        return false;
      }
      bone = skeleton.bones[bone.parentIndex];
    }
    return true;
  };
  return shapes.map(({ boneIndex }) => isShown(boneIndex));
}
