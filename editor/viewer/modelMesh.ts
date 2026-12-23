/**
 * Puts a BFRES model (see core/formats/bfres.ts) in its rest pose, ready to draw: for each shape and one level of
 * detail, the positions and normals in the model's frame, the texture coordinates and the triangle list.
 *
 * Where the vertices are depends on the shape's vertex skin count:
 * - 0: in the frame of the shape's bone, so they are moved by that bone's matrix;
 * - 1: each vertex follows one bone: its "_i0" value is a skin matrix number, and the skeleton's matrix-to-bone list
 *   gives the bone (the smooth matrices come first, then the rigid ones);
 * - 2 or more: already in the model's frame, in the rest pose (smooth skinning blends bones only when animated).
 *
 * The bones' matrices: core/formats/bfresSkeleton.ts.
 */

import { readVertexAttribute, type BfresModel, type BfresShape, type BfresSkeleton } from "../../core/formats/bfres.ts";
import { boneWorldMatrices, type Matrix4 } from "../../core/formats/bfresSkeleton.ts";

export interface ModelShapeMesh {
  readonly shapeName: string;
  readonly materialIndex: number;
  /** x, y, z for each vertex, in the model's frame. */
  readonly positions: Float32Array;
  /** x, y, z for each vertex (unit length), or null when the shape has none. */
  readonly normals: Float32Array | null;
  /** u, v for each vertex ("_u0"), or null when the shape has none. */
  readonly textureCoordinates: Float32Array | null;
  /** Vertex numbers, three per triangle. */
  readonly indices: Uint32Array;
}

function transformInto(target: Float32Array, at: number, matrix: Matrix4, x: number, y: number, z: number, isDirection: boolean): void {
  const w = isDirection ? 0 : 1;
  target[at] = (matrix[0] ?? 0) * x + (matrix[4] ?? 0) * y + (matrix[8] ?? 0) * z + (matrix[12] ?? 0) * w;
  target[at + 1] = (matrix[1] ?? 0) * x + (matrix[5] ?? 0) * y + (matrix[9] ?? 0) * z + (matrix[13] ?? 0) * w;
  target[at + 2] = (matrix[2] ?? 0) * x + (matrix[6] ?? 0) * y + (matrix[10] ?? 0) * z + (matrix[14] ?? 0) * w;
}

function normalize(values: Float32Array): void {
  for (let at = 0; at < values.length; at += 3) {
    const length = Math.hypot(values[at] ?? 0, values[at + 1] ?? 0, values[at + 2] ?? 0);
    if (length > 0) {
      values[at] = (values[at] ?? 0) / length;
      values[at + 1] = (values[at + 1] ?? 0) / length;
      values[at + 2] = (values[at + 2] ?? 0) / length;
    }
  }
}

/** Positions (and normals, or null) taken to where `matrix` puts them. */
export function movedBy(matrix: Matrix4, positions: Float32Array, normals: Float32Array | null): { positions: Float32Array; normals: Float32Array | null } {
  const moved = new Float32Array(positions.length);
  const turned = normals === null ? null : new Float32Array(normals.length);
  for (let at = 0; at + 2 < positions.length; at += 3) {
    transformInto(moved, at, matrix, positions[at] ?? 0, positions[at + 1] ?? 0, positions[at + 2] ?? 0, false);
    if (normals !== null && turned !== null) {
      transformInto(turned, at, matrix, normals[at] ?? 0, normals[at + 1] ?? 0, normals[at + 2] ?? 0, true);
    }
  }
  if (turned !== null) {
    normalize(turned);
  }
  return { positions: moved, normals: turned };
}

/** The matrix each vertex follows, or null when the vertices are already in the model's frame. */
function vertexMatrices(shape: BfresShape, skeleton: BfresSkeleton, worlds: readonly Matrix4[]): ((vertex: number) => Matrix4) | null {
  if (shape.vertexSkinCount >= 2) {
    return null;
  }
  if (shape.vertexSkinCount === 0) {
    const world = worlds[shape.boneIndex];
    if (world === undefined) {
      throw new Error(`Shape "${shape.name}" follows bone ${shape.boneIndex}, but the skeleton has ${worlds.length}.`);
    }
    return () => world;
  }
  const indexAttribute = shape.attributes.find((attribute) => attribute.name === "_i0");
  if (indexAttribute === undefined) {
    throw new Error(`Shape "${shape.name}" has one bone per vertex but no "_i0" attribute.`);
  }
  const matrixNumbers = readVertexAttribute(indexAttribute, shape.vertexCount);
  const perVertex = indexAttribute.format.componentCount;
  return (vertex) => {
    const matrixNumber = matrixNumbers[vertex * perVertex] ?? -1;
    const world = worlds[skeleton.matrixToBone[matrixNumber] ?? -1];
    if (world === undefined) {
      throw new Error(`Shape "${shape.name}": vertex ${vertex} uses skin matrix ${matrixNumber}, which has no bone.`);
    }
    return world;
  };
}

/**
 * The shapes of a model in the rest pose, at one level of detail (0: the most detailed). A shape with fewer levels
 * uses its least detailed one.
 */
export function modelRestPose(model: BfresModel, level = 0): ModelShapeMesh[] {
  const worlds = boneWorldMatrices(model.skeleton);
  return model.shapes.map((shape): ModelShapeMesh => {
    const mesh = shape.meshes[Math.min(level, shape.meshes.length - 1)];
    const positionAttribute = shape.attributes.find((attribute) => attribute.name === "_p0");
    if (mesh === undefined || positionAttribute === undefined) {
      throw new Error(`Shape "${shape.name}" has no triangles or no positions.`);
    }
    const normalAttribute = shape.attributes.find((attribute) => attribute.name === "_n0");
    const textureAttribute = shape.attributes.find((attribute) => attribute.name === "_u0");
    const rawPositions = readVertexAttribute(positionAttribute, shape.vertexCount);
    const rawNormals = normalAttribute === undefined ? null : readVertexAttribute(normalAttribute, shape.vertexCount);
    const positionStride = positionAttribute.format.componentCount;
    const normalStride = normalAttribute?.format.componentCount ?? 0;
    const positions = new Float32Array(shape.vertexCount * 3);
    const normals = rawNormals === null ? null : new Float32Array(shape.vertexCount * 3);
    const matrixOf = vertexMatrices(shape, model.skeleton, worlds);
    for (let vertex = 0; vertex < shape.vertexCount; vertex++) {
      const p = vertex * positionStride;
      const [x, y, z] = [rawPositions[p] ?? 0, rawPositions[p + 1] ?? 0, rawPositions[p + 2] ?? 0];
      const n = vertex * normalStride;
      const [nx, ny, nz] = rawNormals === null ? [0, 0, 0] : [rawNormals[n] ?? 0, rawNormals[n + 1] ?? 0, rawNormals[n + 2] ?? 0];
      if (matrixOf === null) {
        positions.set([x, y, z], vertex * 3);
        normals?.set([nx, ny, nz], vertex * 3);
      } else {
        const matrix = matrixOf(vertex);
        transformInto(positions, vertex * 3, matrix, x, y, z, false);
        if (normals !== null) {
          transformInto(normals, vertex * 3, matrix, nx, ny, nz, true);
        }
      }
    }
    if (normals !== null) {
      normalize(normals);
    }
    let textureCoordinates: Float32Array | null = null;
    if (textureAttribute !== undefined && textureAttribute.format.componentCount >= 2) {
      const raw = readVertexAttribute(textureAttribute, shape.vertexCount);
      const stride = textureAttribute.format.componentCount;
      textureCoordinates = new Float32Array(shape.vertexCount * 2);
      for (let vertex = 0; vertex < shape.vertexCount; vertex++) {
        textureCoordinates[vertex * 2] = raw[vertex * stride] ?? 0;
        textureCoordinates[vertex * 2 + 1] = raw[vertex * stride + 1] ?? 0;
      }
    }
    return { shapeName: shape.name, materialIndex: shape.materialIndex, positions, normals, textureCoordinates, indices: mesh.indices };
  });
}

/**
 * The shapes shown at rest: a shape is hidden when the bone it follows, or one of that bone's parents, is hidden by
 * the rest state's bone visibility (`hiddenBones`, by name). Returns one flag per shape.
 */
export function visibleShapes(model: BfresModel, hiddenBones: ReadonlySet<string>): boolean[] {
  const bones = model.skeleton.bones;
  const isShown = (index: number): boolean => {
    for (let bone = bones[index], steps = 0; bone !== undefined && steps <= bones.length; bone = bones[bone.parentIndex], steps++) {
      if (hiddenBones.has(bone.name)) {
        return false;
      }
    }
    return true;
  };
  return model.shapes.map((shape) => isShown(shape.boneIndex));
}

/** The box around all the shapes: [min x, min y, min z, max x, max y, max z]. */
export function boundsOf(meshes: readonly ModelShapeMesh[]): [number, number, number, number, number, number] {
  const box: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    for (let at = 0; at < mesh.positions.length; at += 3) {
      for (let axis = 0; axis < 3; axis++) {
        const value = mesh.positions[at + axis] ?? 0;
        box[axis] = Math.min(box[axis] ?? Infinity, value);
        box[axis + 3] = Math.max(box[axis + 3] ?? -Infinity, value);
      }
    }
  }
  return box;
}
