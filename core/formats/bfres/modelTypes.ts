/**
 * The parts of a 3D model of the game, as its file gives them.
 */

import type { Vector3 } from "../../geometry/vector3.ts";

export type Vector4 = readonly [number, number, number, number];

export interface BfresFile {
  /** Almost all the models of the game have 0x000A0201. */
  readonly version: number;
  readonly models: readonly BfresModel[];
}

export interface BfresModel {
  readonly name: string;
  readonly skeleton: BfresSkeleton;
  readonly materials: readonly BfresMaterial[];
  readonly shapes: readonly BfresShape[];
}

/**
 * Three angles in radians, or a quaternion. An angle is still written with four numbers, and the last one is not used.
 */
export type RotationKind = "euler" | "quaternion";

export interface BfresSkeleton {
  readonly rotation: RotationKind;
  readonly bones: readonly BfresBone[];
  /** The bone of each matrix that moves the vertices. The smooth matrices come first, and then the rigid ones. */
  readonly matrixToBone: readonly number[];
  readonly smoothMatrixCount: number;
}

export interface BfresBone {
  readonly name: string;
  /** The position of its parent in the list of the bones. It is -1 for a bone without a parent. */
  readonly parentIndex: number;
  readonly smoothMatrixIndex: number;
  readonly rigidMatrixIndex: number;
  readonly scale: Vector3;
  readonly rotation: Vector4;
  readonly translation: Vector3;
}

/** The values of a setting of a material. They are all texts, or all numbers. */
export type SettingValues = readonly (string | number)[];

export interface BfresMaterial {
  readonly name: string;
  /** Its textures, such as "<name>_Alb" for the colours or "<name>_Nrm" for the relief. */
  readonly textureNames: readonly string[];
  /** What each texture is for, in the same order: "_a0" is the colour, "_n0" is the relief. */
  readonly samplerNames: readonly string[];
  /** Its settings by name. For example, "gsys_alpha_test_enable" is ["true"]. */
  readonly renderInfo: ReadonlyMap<string, SettingValues>;
}

export interface BfresShape {
  readonly name: string;
  readonly materialIndex: number;
  /** The bone that the shape follows, when its vertices do not follow bones of their own. */
  readonly boneIndex: number;
  /**
   * The number of bones that a vertex follows. With 0, the vertices are in the frame of the bone of the shape. With 1,
   * each vertex is in the frame of its own bone. With more, the vertices are in the frame of the model.
   */
  readonly vertexSkinCount: number;
  /** The bones that the vertices follow. */
  readonly skinBoneIndices: readonly number[];
  readonly vertexCount: number;
  readonly attributes: readonly BfresVertexAttribute[];
  /** The levels of detail. The first one has the most. */
  readonly meshes: readonly BfresMesh[];
}

/** One level of detail of a shape: a list of triangles. */
export interface BfresMesh {
  /** The numbers of the vertices, three for each triangle. */
  readonly indices: Uint32Array;
  readonly subMeshes: readonly BfresSubMesh[];
}

/** A part of the list of triangles. */
export interface BfresSubMesh {
  /** The first number of the part, and how many there are. */
  readonly start: number;
  readonly count: number;
}

/** How a number of a vertex is written. "unorm" goes from 0 to 1, and "snorm" from -1 to 1. */
export type AttributeNumberKind = "unorm" | "snorm" | "uint" | "float";

export interface AttributeFormat {
  /** The number of the format in the file, for the messages. */
  readonly code: number;
  readonly numberKind: AttributeNumberKind;
  readonly componentCount: number;
  /**
   * The size of each number in bits. It is 0 when the four numbers are packed in 32 bits: three of 10 bits and one of
   * 2.
   */
  readonly componentBits: number;
  /** The size for one vertex, in bytes. */
  readonly byteSize: number;
}

/** One thing that each vertex has, such as its position. */
export interface BfresVertexAttribute {
  /**
   * "_p0" is the position, "_n0" the normal, "_u0" the place on the texture, "_c0" the colour, "_i0" the bones and
   * "_w0" their weights.
   */
  readonly name: string;
  readonly format: AttributeFormat;
  /**
   * The bytes of the vertices. Each vertex takes `stride` bytes, and the attribute is `offset` bytes after its start.
   */
  readonly buffer: Uint8Array;
  readonly stride: number;
  readonly offset: number;
}
