/**
 * Reads a BFRES model file (the game's 3D models, "Model/<name>.<name>.bfres.zs" once decompressed): its skeleton,
 * its materials (with the names of their textures) and its shapes (vertex data and triangle lists).
 *
 * The game uses version 10 of the Switch layout. Nothing is converted here: the vertex data stays in the file, and
 * `readVertexAttribute` decodes one attribute when it is needed. Textures are separate files
 * ("Tex/<texture name>.bntx.zs", see bntx.ts).
 *
 * Layout (little-endian; "offset" = 64-bit offset from the start of the file, "string" = offset of a 16-bit length
 * followed by UTF-8 bytes):
 * - File header: "FRES    " (8 bytes), version at 0x08, model array at 0x28, buffer memory pool description at 0xB0
 *   (a 32-bit size at +4, then the offset of the vertex and index data at +8), model count (16 bits) at 0xDC.
 * - Model ("FMDL", 0x78 bytes): name +0x08, skeleton +0x18, vertex buffer array +0x20, shape array +0x28, material
 *   array +0x38; counts (16 bits) of vertex buffers, shapes and materials at +0x68.
 * - Vertex buffer ("FVTX", 0x58 bytes): attribute array +0x08 (0x10 bytes each), buffer size array +0x30 and stride
 *   array +0x38 (0x10 bytes each, 32-bit value first); data offset in the memory pool (32 bits) +0x48, attribute count
 *   +0x4C, buffer count +0x4D, vertex count (32 bits) +0x50. The buffers follow each other in the memory pool, each
 *   one starting on a multiple of 8.
 * - Attribute: name +0x00, format +0x08 (byte 0: number kind, byte 1: layout), offset in the vertex (16 bits) +0x0C,
 *   buffer index (16 bits) +0x0E.
 * - Shape ("FSHP", 0x60 bytes): name +0x08, mesh array +0x18 (one mesh per level of detail, 0x38 bytes each), skin bone
 *   list +0x20; at +0x50, 16 bits each: index, material index, bone index, vertex buffer index, skin bone count; then
 *   8 bits each: vertex skin count, mesh count.
 * - Mesh: sub-mesh array +0x00 (offset and count, 32 bits each), index data offset in the memory pool (32 bits) +0x20,
 *   primitive type +0x24 (3 = triangles), index format +0x28 (1 = 16 bits, 2 = 32 bits), index count +0x2C, first
 *   vertex +0x30, sub-mesh count (16 bits) +0x34.
 * - Material ("FMAT", 0xB0 bytes): name +0x08, shader information +0x10, texture name array +0x20 (one string offset
 *   each), sampler array +0x30 (0x20 bytes each), sampler dictionary +0x38, render setting values +0x40, their counts
 *   (16 bits each) +0x48 and their offsets in the values (16 bits each) +0x50; texture count (8 bits) +0xA3.
 * - Shader information: the shader description +0x00. Shader description (shared by the materials of one shader): its
 *   render setting descriptions +0x10 (0x10 bytes each: name, then the kind on 8 bits: 0 integers, 1 floats,
 *   2 strings) and their count (16 bits) +0x48. A material's render setting i has its own count and offset; its values
 *   are 32-bit numbers or string offsets (8 bytes each).
 * - Skeleton ("FSKL"): flags (32 bits) +0x04 (0x1000: Euler angles, else quaternions), bone array +0x10 (0x58 bytes
 *   each), matrix-to-bone list +0x18 (16 bits each: the smooth matrices first, then the rigid ones); at +0x38, 16 bits
 *   each: bone count, smooth matrix count, rigid matrix count.
 * - Bone: name +0x00; at +0x20, 16 bits each: index, parent index (0xFFFF: none), smooth matrix index, rigid matrix
 *   index; scale (3 floats) +0x30, rotation (4 floats) +0x3C, translation (3 floats) +0x4C.
 */

const MODEL_SIZE = 0x78;
const VERTEX_BUFFER_SIZE = 0x58;
const ATTRIBUTE_SIZE = 0x10;
const BUFFER_INFO_SIZE = 0x10;
const SHAPE_SIZE = 0x60;
const MESH_SIZE = 0x38;
const SUB_MESH_SIZE = 0x08;
const MATERIAL_SIZE = 0xb0;
const BONE_SIZE = 0x58;
const BUFFER_ALIGNMENT = 8;
const NO_BONE = 0xffff;
const EULER_ROTATION_FLAG = 0x1000;
const TRIANGLE_LIST = 3;

export type Vector3 = readonly [number, number, number];
export type Vector4 = readonly [number, number, number, number];

/** How the numbers of an attribute are stored. */
export type AttributeNumberKind = "unorm" | "snorm" | "uint" | "float";

export interface AttributeFormat {
  /** The raw code (number kind × 256 + layout), for messages. */
  readonly code: number;
  readonly numberKind: AttributeNumberKind;
  readonly componentCount: number;
  /** Bits per component; 0 for the packed 10-10-10-2 layout. */
  readonly componentBits: number;
  /** Bytes per vertex. */
  readonly byteSize: number;
}

export interface BfresVertexAttribute {
  /** The game's attribute name: "_p0" position, "_n0" normal, "_t0" tangent, "_u0" texture coordinates, "_c0" colour,
   *  "_i0" skin matrix indices, "_w0" skin weights… */
  readonly name: string;
  readonly format: AttributeFormat;
  /** The buffer that holds it: its bytes start at the first vertex. */
  readonly buffer: Uint8Array;
  readonly stride: number;
  /** Offset of the attribute inside one vertex. */
  readonly offset: number;
}

export interface BfresSubMesh {
  /** Offset in the index list (in indices, not bytes) and number of indices. */
  readonly start: number;
  readonly count: number;
}

/** One level of detail of a shape: a triangle list. */
export interface BfresMesh {
  /** Vertex numbers, three per triangle, with the first vertex already added. */
  readonly indices: Uint32Array;
  readonly subMeshes: readonly BfresSubMesh[];
}

export interface BfresShape {
  readonly name: string;
  readonly materialIndex: number;
  /** The bone the shape follows when its vertices are not skinned (vertex skin count 0). */
  readonly boneIndex: number;
  /** 0: the vertices are in the frame of the shape's bone; 1: each vertex follows one bone (a rigid matrix, given by
   *  "_i0"); 2 or more: the vertices are in the model's frame and blend several bones (smooth skinning). */
  readonly vertexSkinCount: number;
  /** The bones the skinned vertices use. */
  readonly skinBoneIndices: readonly number[];
  readonly vertexCount: number;
  readonly attributes: readonly BfresVertexAttribute[];
  /** The levels of detail, the most detailed first. */
  readonly meshes: readonly BfresMesh[];
}

export interface BfresMaterial {
  readonly name: string;
  /** The textures it uses, in the order of its samplers (for example "<name>_Alb", "<name>_Nrm"). */
  readonly textureNames: readonly string[];
  /** The sampler names, in the same order ("_a0" colour, "_n0" normal…). */
  readonly samplerNames: readonly string[];
  /**
   * The material's render settings, by name: for example "gsys_render_state_mode" ["opaque"], "gsys_alpha_test_enable"
   * ["true"], "gsys_render_state_display_face" ["front"]. Each one has a list of strings or numbers.
   */
  readonly renderInfo: ReadonlyMap<string, readonly (string | number)[]>;
}

export interface BfresBone {
  readonly name: string;
  /** Index of the parent bone, or -1 for a root bone. */
  readonly parentIndex: number;
  readonly smoothMatrixIndex: number;
  readonly rigidMatrixIndex: number;
  readonly scale: Vector3;
  /** Euler angles in radians (X, Y, Z, unused) or a quaternion (X, Y, Z, W), see `BfresSkeleton.rotation`. */
  readonly rotation: Vector4;
  readonly translation: Vector3;
}

export interface BfresSkeleton {
  readonly rotation: "euler" | "quaternion";
  readonly bones: readonly BfresBone[];
  /** For each skin matrix (smooth matrices first, then rigid ones), the bone it follows. */
  readonly matrixToBone: readonly number[];
  readonly smoothMatrixCount: number;
}

export interface BfresModel {
  readonly name: string;
  readonly skeleton: BfresSkeleton;
  readonly materials: readonly BfresMaterial[];
  readonly shapes: readonly BfresShape[];
}

export interface BfresFile {
  /** The version number at 0x08 (0x000A0201 for almost every model of the game). */
  readonly version: number;
  readonly models: readonly BfresModel[];
}

const NUMBER_KINDS: Readonly<Record<number, AttributeNumberKind>> = { 1: "unorm", 2: "snorm", 3: "uint", 5: "float" };

/** Layouts: component count and bits per component (0 = packed 10-10-10-2). */
const LAYOUTS: Readonly<Record<number, readonly [number, number]>> = {
  0x02: [1, 8],
  0x09: [2, 8],
  0x0b: [4, 8],
  0x0e: [4, 0],
  0x12: [2, 16],
  0x15: [4, 16],
  0x17: [2, 32],
  0x18: [3, 32],
};

export function attributeFormat(code: number): AttributeFormat {
  const numberKind = NUMBER_KINDS[code >> 8];
  const layout = LAYOUTS[code & 0xff];
  if (numberKind === undefined || layout === undefined) {
    throw new Error(`Unknown vertex attribute format 0x${code.toString(16).padStart(4, "0")}.`);
  }
  const [componentCount, componentBits] = layout;
  const byteSize = componentBits === 0 ? 4 : (componentCount * componentBits) / 8;
  return { code, numberKind, componentCount, componentBits, byteSize };
}

/** Checked reads in the file: a broken file gives a clear error instead of wrong values. */
class FileView {
  readonly bytes: Uint8Array;
  private readonly view: DataView;
  private readonly decoder = new TextDecoder("utf-8", { fatal: true });

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private check(at: number, count: number): void {
    if (!Number.isInteger(at) || at < 0 || at + count > this.bytes.length) {
      throw new RangeError(`This BFRES file is broken: it needs ${count} bytes at ${at}, but it has ${this.bytes.length}.`);
    }
  }

  u8(at: number): number {
    this.check(at, 1);
    return this.view.getUint8(at);
  }

  u16(at: number): number {
    this.check(at, 2);
    return this.view.getUint16(at, true);
  }

  i16(at: number): number {
    this.check(at, 2);
    return this.view.getInt16(at, true);
  }

  u32(at: number): number {
    this.check(at, 4);
    return this.view.getUint32(at, true);
  }

  f32(at: number): number {
    this.check(at, 4);
    return this.view.getFloat32(at, true);
  }

  /** A 64-bit offset; 0 means "nothing". */
  offset(at: number): number {
    this.check(at, 8);
    const value = this.view.getBigUint64(at, true);
    if (value >= BigInt(this.bytes.length)) {
      throw new RangeError(`This BFRES file is broken: the offset at ${at} points outside the file.`);
    }
    return Number(value);
  }

  /** The block at the offset stored at `at`, checked by its 4-letter signature. */
  block(at: number, signature: string): number {
    const start = this.offset(at);
    this.check(start, 4);
    const found = String.fromCharCode(...this.bytes.subarray(start, start + 4));
    if (found !== signature) {
      throw new Error(`This BFRES file is broken: "${signature}" was expected at ${start}, "${found}" was found.`);
    }
    return start;
  }

  string(at: number): string {
    const start = this.offset(at);
    if (start === 0) {
      return "";
    }
    const length = this.u16(start);
    this.check(start + 2, length);
    return this.decoder.decode(this.bytes.subarray(start + 2, start + 2 + length));
  }

  vector3(at: number): Vector3 {
    return [this.f32(at), this.f32(at + 4), this.f32(at + 8)];
  }

  vector4(at: number): Vector4 {
    return [this.f32(at), this.f32(at + 4), this.f32(at + 8), this.f32(at + 12)];
  }

  slice(at: number, count: number): Uint8Array {
    this.check(at, count);
    return this.bytes.subarray(at, at + count);
  }
}

function alignUp(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}

function readSkeleton(file: FileView, at: number): BfresSkeleton {
  const flags = file.u32(at + 0x04);
  const bonesAt = file.offset(at + 0x10);
  const matricesAt = file.offset(at + 0x18);
  const boneCount = file.u16(at + 0x38);
  const smoothMatrixCount = file.u16(at + 0x3a);
  const rigidMatrixCount = file.u16(at + 0x3c);
  const bones = Array.from({ length: boneCount }, (_, index): BfresBone => {
    const bone = bonesAt + BONE_SIZE * index;
    const parent = file.u16(bone + 0x22);
    return {
      name: file.string(bone),
      parentIndex: parent === NO_BONE ? -1 : parent,
      smoothMatrixIndex: file.i16(bone + 0x24),
      rigidMatrixIndex: file.i16(bone + 0x26),
      scale: file.vector3(bone + 0x30),
      rotation: file.vector4(bone + 0x3c),
      translation: file.vector3(bone + 0x4c),
    };
  });
  const matrixCount = smoothMatrixCount + rigidMatrixCount;
  const matrixToBone =
    matrixCount === 0 ? [] : Array.from({ length: matrixCount }, (_, index) => file.u16(matricesAt + 2 * index));
  return { rotation: (flags & EULER_ROTATION_FLAG) !== 0 ? "euler" : "quaternion", bones, matrixToBone, smoothMatrixCount };
}

function readMaterial(file: FileView, at: number): BfresMaterial {
  const textureCount = file.u8(at + 0xa3);
  const texturesAt = file.offset(at + 0x20);
  const textureNames = Array.from({ length: textureCount }, (_, index) => file.string(texturesAt + 8 * index));
  const samplerDictionary = file.offset(at + 0x38);
  // Dictionary: a 32-bit signature, a 32-bit count, then (count + 1) entries of 0x10 bytes; entry 0 is the root and
  // each entry's name is at +0x08.
  const samplerCount = samplerDictionary === 0 ? 0 : file.u32(samplerDictionary + 4);
  const samplerNames = Array.from({ length: samplerCount }, (_, index) => file.string(samplerDictionary + 0x10 * (index + 2)));
  return { name: file.string(at + 0x08), textureNames, samplerNames, renderInfo: readRenderInfo(file, at) };
}

const RENDER_INFO_DESCRIPTION_SIZE = 0x10;

function readRenderInfo(file: FileView, material: number): Map<string, (string | number)[]> {
  const result = new Map<string, (string | number)[]>();
  const shaderInfo = file.offset(material + 0x10);
  if (shaderInfo === 0) {
    return result;
  }
  const shader = file.offset(shaderInfo);
  const valuesAt = file.offset(material + 0x40);
  const countsAt = file.offset(material + 0x48);
  const offsetsAt = file.offset(material + 0x50);
  if (shader === 0 || valuesAt === 0 || countsAt === 0 || offsetsAt === 0) {
    return result;
  }
  const descriptionsAt = file.offset(shader + 0x10);
  const settingCount = file.u16(shader + 0x48);
  for (let index = 0; index < settingCount; index++) {
    const description = descriptionsAt + RENDER_INFO_DESCRIPTION_SIZE * index;
    const name = file.string(description);
    const kind = file.u8(description + 8);
    const count = file.u16(countsAt + 2 * index);
    const start = valuesAt + file.u16(offsetsAt + 2 * index);
    const values = Array.from({ length: count }, (_, value): string | number =>
      kind === 2 ? file.string(start + 8 * value) : kind === 1 ? file.f32(start + 4 * value) : file.u32(start + 4 * value),
    );
    result.set(name, values);
  }
  return result;
}

interface VertexBufferInfo {
  readonly vertexCount: number;
  readonly attributes: readonly BfresVertexAttribute[];
}

function readVertexBuffer(file: FileView, at: number, poolStart: number): VertexBufferInfo {
  const attributesAt = file.offset(at + 0x08);
  const sizesAt = file.offset(at + 0x30);
  const stridesAt = file.offset(at + 0x38);
  const dataOffset = file.u32(at + 0x48);
  const attributeCount = file.u8(at + 0x4c);
  const bufferCount = file.u8(at + 0x4d);
  const vertexCount = file.u32(at + 0x50);
  const buffers: { bytes: Uint8Array; stride: number }[] = [];
  let bufferStart = poolStart + dataOffset;
  for (let index = 0; index < bufferCount; index++) {
    const size = file.u32(sizesAt + BUFFER_INFO_SIZE * index);
    const stride = file.u32(stridesAt + BUFFER_INFO_SIZE * index);
    buffers.push({ bytes: file.slice(bufferStart, size), stride });
    bufferStart += alignUp(size, BUFFER_ALIGNMENT);
  }
  const attributes = Array.from({ length: attributeCount }, (_, index): BfresVertexAttribute => {
    const attribute = attributesAt + ATTRIBUTE_SIZE * index;
    const name = file.string(attribute);
    const format = attributeFormat((file.u8(attribute + 0x08) << 8) | file.u8(attribute + 0x09));
    const offset = file.u16(attribute + 0x0c);
    const bufferIndex = file.u16(attribute + 0x0e);
    const buffer = buffers[bufferIndex];
    if (buffer === undefined) {
      throw new Error(`Attribute "${name}" uses buffer ${bufferIndex}, but the vertex buffer has ${bufferCount}.`);
    }
    if (offset + format.byteSize > buffer.stride || buffer.stride * Math.max(0, vertexCount - 1) + offset + format.byteSize > buffer.bytes.length) {
      throw new Error(`Attribute "${name}" does not fit in its buffer.`);
    }
    return { name, format, buffer: buffer.bytes, stride: buffer.stride, offset };
  });
  return { vertexCount, attributes };
}

function readMesh(file: FileView, at: number, poolStart: number, vertexCount: number, shapeName: string): BfresMesh {
  const subMeshesAt = file.offset(at + 0x00);
  const indicesOffset = file.u32(at + 0x20);
  const primitive = file.u32(at + 0x24);
  const indexFormat = file.u32(at + 0x28);
  const indexCount = file.u32(at + 0x2c);
  const firstVertex = file.u32(at + 0x30);
  const subMeshCount = file.u16(at + 0x34);
  if (primitive !== TRIANGLE_LIST) {
    throw new Error(`Shape "${shapeName}" uses primitive type ${primitive}; only triangle lists (3) are read.`);
  }
  if (indexFormat !== 1 && indexFormat !== 2) {
    throw new Error(`Shape "${shapeName}" uses index format ${indexFormat}; only 16 bits (1) and 32 bits (2) are read.`);
  }
  const indexSize = indexFormat === 1 ? 2 : 4;
  const stored = file.slice(poolStart + indicesOffset, indexCount * indexSize);
  const storedView = new DataView(stored.buffer, stored.byteOffset, stored.byteLength);
  const indices = new Uint32Array(indexCount);
  for (let index = 0; index < indexCount; index++) {
    const vertex = (indexSize === 2 ? storedView.getUint16(2 * index, true) : storedView.getUint32(4 * index, true)) + firstVertex;
    if (vertex >= vertexCount) {
      throw new Error(`Shape "${shapeName}" uses vertex ${vertex}, but it has ${vertexCount}.`);
    }
    indices[index] = vertex;
  }
  const subMeshes = Array.from({ length: subMeshCount }, (_, index): BfresSubMesh => {
    const subMesh = subMeshesAt + SUB_MESH_SIZE * index;
    return { start: file.u32(subMesh) / indexSize, count: file.u32(subMesh + 4) };
  });
  return { indices, subMeshes };
}

function readShape(file: FileView, at: number, vertexBuffers: readonly VertexBufferInfo[], poolStart: number): BfresShape {
  const name = file.string(at + 0x08);
  const meshesAt = file.offset(at + 0x18);
  const skinBonesAt = file.offset(at + 0x20);
  const materialIndex = file.u16(at + 0x52);
  const boneIndex = file.u16(at + 0x54);
  const vertexBufferIndex = file.u16(at + 0x56);
  const skinBoneCount = file.u16(at + 0x58);
  const vertexSkinCount = file.u8(at + 0x5a);
  const meshCount = file.u8(at + 0x5b);
  const vertexBuffer = vertexBuffers[vertexBufferIndex];
  if (vertexBuffer === undefined) {
    throw new Error(`Shape "${name}" uses vertex buffer ${vertexBufferIndex}, but the model has ${vertexBuffers.length}.`);
  }
  const skinBoneIndices = Array.from({ length: skinBoneCount }, (_, index) => file.u16(skinBonesAt + 2 * index));
  const meshes = Array.from({ length: meshCount }, (_, index) =>
    readMesh(file, meshesAt + MESH_SIZE * index, poolStart, vertexBuffer.vertexCount, name),
  );
  return {
    name,
    materialIndex,
    boneIndex,
    vertexSkinCount,
    skinBoneIndices,
    vertexCount: vertexBuffer.vertexCount,
    attributes: vertexBuffer.attributes,
    meshes,
  };
}

function readModel(file: FileView, at: number, poolStart: number): BfresModel {
  const vertexBufferCount = file.u16(at + 0x68);
  const shapeCount = file.u16(at + 0x6a);
  const materialCount = file.u16(at + 0x6c);
  const skeleton = readSkeleton(file, file.block(at + 0x18, "FSKL"));
  const vertexBuffersAt = vertexBufferCount === 0 ? 0 : file.block(at + 0x20, "FVTX");
  const vertexBuffers = Array.from({ length: vertexBufferCount }, (_, index) =>
    readVertexBuffer(file, vertexBuffersAt + VERTEX_BUFFER_SIZE * index, poolStart),
  );
  const materialsAt = materialCount === 0 ? 0 : file.block(at + 0x38, "FMAT");
  const materials = Array.from({ length: materialCount }, (_, index) => readMaterial(file, materialsAt + MATERIAL_SIZE * index));
  const shapesAt = shapeCount === 0 ? 0 : file.block(at + 0x28, "FSHP");
  const shapes = Array.from({ length: shapeCount }, (_, index) => readShape(file, shapesAt + SHAPE_SIZE * index, vertexBuffers, poolStart));
  return { name: file.string(at + 0x08), skeleton, materials, shapes };
}

export function readBfres(bytes: Uint8Array): BfresFile {
  const file = new FileView(bytes);
  const magic = String.fromCharCode(...file.slice(0, 8));
  if (magic !== "FRES    ") {
    throw new Error(`This is not a BFRES file: it starts with "${magic}".`);
  }
  const version = file.u32(0x08);
  const modelCount = file.u16(0xdc);
  const poolInfo = file.offset(0xb0);
  const poolStart = poolInfo === 0 ? 0 : file.offset(poolInfo + 0x08);
  const modelsAt = modelCount === 0 ? 0 : file.block(0x28, "FMDL");
  const models = Array.from({ length: modelCount }, (_, index) => readModel(file, modelsAt + MODEL_SIZE * index, poolStart));
  return { version, models };
}

const BONE_VISIBILITY_SIZE = 0x60;

/** A bone visibility animation ("FBVS"): which bones it shows or hides at its first frame. */
export interface BfresBoneVisibility {
  /** The animation's name, for example "Wait" (the rest state). */
  readonly name: string;
  readonly boneNames: readonly string[];
  /** For each bone of `boneNames`, whether it is shown at the first frame. */
  readonly initiallyVisible: readonly boolean[];
}

/**
 * The bone visibility animations of an animation file ("Model/<name>.anim.bfres.zs"). In the file header, their array
 * is at 0x78 and their count (16 bits) at 0xE6. In each one (0x60 bytes): name +0x08, initial values +0x30 (one bit per
 * bone, lowest bit first), bone name array +0x38 (one string offset each), bone count (16 bits) +0x58. The curves that
 * change the visibility later are not read.
 */
export function readBoneVisibilityAnimations(bytes: Uint8Array): BfresBoneVisibility[] {
  const file = new FileView(bytes);
  const magic = String.fromCharCode(...file.slice(0, 8));
  if (magic !== "FRES    ") {
    throw new Error(`This is not a BFRES file: it starts with "${magic}".`);
  }
  const count = file.u16(0xe6);
  const first = count === 0 ? 0 : file.block(0x78, "FBVS");
  return Array.from({ length: count }, (_, index): BfresBoneVisibility => {
    const at = first + BONE_VISIBILITY_SIZE * index;
    const boneCount = file.u16(at + 0x58);
    const namesAt = file.offset(at + 0x38);
    const valuesAt = file.offset(at + 0x30);
    const boneNames = Array.from({ length: boneCount }, (_, bone) => file.string(namesAt + 8 * bone));
    const initiallyVisible = boneNames.map((_, bone) => ((file.u8(valuesAt + (bone >> 3)) >> (bone & 7)) & 1) === 1);
    return { name: file.string(at + 0x08), boneNames, initiallyVisible };
  });
}

const SKELETAL_ANIMATION_SIZE = 0x50;
const BONE_ANIMATION_SIZE = 0x38;
const BASE_SCALE = 0x08;
const BASE_ROTATION = 0x10;
const BASE_TRANSLATION = 0x20;

/** One bone of a skeletal animation at its first frame; a part the animation leaves out is null (the bone's own). */
export interface BfresBonePose {
  readonly name: string;
  readonly scale: Vector3 | null;
  /** Euler angles in radians (X, Y, Z, unused) or a quaternion (X, Y, Z, W), see `BfresAnimationPose.rotation`. */
  readonly rotation: Vector4 | null;
  readonly translation: Vector3 | null;
}

/** A skeletal animation ("FSKA"), its pose at the first frame only. */
export interface BfresAnimationPose {
  /** The animation's name, for example "WaitSitting". */
  readonly name: string;
  readonly frameCount: number;
  readonly rotation: "euler" | "quaternion";
  readonly bones: readonly BfresBonePose[];
}

/**
 * How one value of a bone changes over time: keys at frames, each with its value and its slope (change per frame),
 * joined by cubic Hermite curves. Two keys at the same frame make a jump.
 */
export interface BfresAnimationCurve {
  /** Which value: its offset among the bone's values (scale 4, 8, 12; translation 16, 20, 24; rotation 32 to 44). */
  readonly target: number;
  readonly frames: Float32Array;
  readonly values: Float32Array;
  readonly slopes: Float32Array;
}

/** One bone of a skeletal animation: its first frame, and the curves of the values that move. */
export interface BfresBoneAnimation extends BfresBonePose {
  readonly curves: readonly BfresAnimationCurve[];
}

/** A skeletal animation ("FSKA") whole. */
export interface BfresSkeletalAnimation extends BfresAnimationPose {
  readonly bones: readonly BfresBoneAnimation[];
  /** Curves left out because their kind is not understood (16 of the game's 1,227,408). */
  readonly skippedCurves: number;
}

const CURVE_SIZE = 0x30;
const CURVE_FRAME_TYPE = 0x0003;
const CURVE_KEY_TYPE = 0x000c;
const CURVE_FRAME_SCALE = 0x0400;
const CURVE_QUANTIZED = 0x0800;
/** The bits seen on every curve read (0x4000), and those whose meaning is known. */
const CURVE_KNOWN_BITS = 0x4000 | CURVE_QUANTIZED | CURVE_FRAME_SCALE | CURVE_KEY_TYPE | CURVE_FRAME_TYPE;
const CURVE_ALWAYS = 0x4000;

/**
 * Reads one curve (0x30 bytes), or null when its kind is not understood. Learned from the game's 814 animation files
 * (2026-12-04), not from a description of the format:
 * - frames +0x00, keys +0x08, flags (16 bits) +0x10, key count (16 bits) +0x12, target (32 bits) +0x14, first and
 *   last frame (floats) +0x18 and +0x1C, frame scale (float) +0x20, value scale and offset (floats) +0x24 and +0x28;
 * - flags: bits 0-1 the frames' type (0 floats, 1 16 bits, 2 8 bits, unsigned), bits 2-3 the keys' (0 floats, 1 16 bits,
 *   2 8 bits, unsigned), 0x0800 the keys are quantized, 0x0400 the frames are multiplied by the frame scale (else 16-bit
 *   frames are 1/32 of a frame); 0x4000 always; other bits (bits 4-6, 0x3000, 0x0300) are not understood;
 * - keys of floats: a value and a slope (per frame) for each key; quantized keys: first the slopes' scale and offset
 *   (floats), then for each key a value (offset + scale · q) and a slope (slope offset + slope scale · q). Measured:
 *   99.9 % of the curves start at the bone's base value, and 99 % of the slopes have the sign of the curve around them.
 */
function readCurve(file: FileView, at: number): BfresAnimationCurve | null {
  const flags = file.u16(at + 0x10);
  const frameType = flags & CURVE_FRAME_TYPE;
  const keyType = (flags & CURVE_KEY_TYPE) >> 2;
  if ((flags & ~CURVE_KNOWN_BITS) !== 0 || (flags & CURVE_ALWAYS) === 0 || frameType === 3 || keyType === 3 || (keyType !== 0) !== ((flags & CURVE_QUANTIZED) !== 0)) {
    return null;
  }
  const count = file.u16(at + 0x12);
  const framesAt = file.offset(at);
  const keysAt = file.offset(at + 0x08);
  const frameScale = (flags & CURVE_FRAME_SCALE) !== 0 ? file.f32(at + 0x20) : frameType === 1 ? 1 / 32 : 1;
  const scale = file.f32(at + 0x24);
  const offset = file.f32(at + 0x28);
  const frames = new Float32Array(count);
  const values = new Float32Array(count);
  const slopes = new Float32Array(count);
  const keySize = keyType === 0 ? 4 : keyType === 1 ? 2 : 1;
  const slopeScale = keyType === 0 ? 1 : file.f32(keysAt);
  const slopeOffset = keyType === 0 ? 0 : file.f32(keysAt + 4);
  const firstKey = keyType === 0 ? keysAt : keysAt + 8;
  const key = (where: number): number => (keyType === 0 ? file.f32(where) : keyType === 1 ? file.u16(where) : file.u8(where));
  for (let index = 0; index < count; index++) {
    const frame = frameType === 0 ? file.f32(framesAt + 4 * index) : frameType === 1 ? file.u16(framesAt + 2 * index) : file.u8(framesAt + index);
    frames[index] = frame * frameScale;
    const where = firstKey + 2 * keySize * index;
    values[index] = keyType === 0 ? key(where) : offset + scale * key(where);
    slopes[index] = keyType === 0 ? key(where + keySize) : slopeOffset + slopeScale * key(where + keySize);
  }
  return { target: file.u32(at + 0x14), frames, values, slopes };
}

/** A curve's value at a frame (before its first key: the first value; after its last: the last). */
export function curveValueAt(curve: BfresAnimationCurve, frame: number): number {
  const { frames, values, slopes } = curve;
  const last = frames.length - 1;
  if (last < 0) {
    return 0;
  }
  if (frame <= (frames[0] ?? 0)) {
    return values[0] ?? 0;
  }
  if (frame >= (frames[last] ?? 0)) {
    return values[last] ?? 0;
  }
  // The last key at or before the frame (of two keys at one frame, the second: the jump is done).
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((frames[middle] ?? 0) <= frame) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const start = frames[low] ?? 0;
  const length = (frames[high] ?? 0) - start;
  if (length <= 0) {
    return values[high] ?? 0;
  }
  const t = (frame - start) / length;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * (values[low] ?? 0) +
    (t3 - 2 * t2 + t) * length * (slopes[low] ?? 0) +
    (-2 * t3 + 3 * t2) * (values[high] ?? 0) +
    (t3 - t2) * length * (slopes[high] ?? 0)
  );
}

/** A bone of an animation at a frame: its base values, with what its curves give at that frame. */
export function bonePoseAt(bone: BfresBoneAnimation, frame: number): BfresBonePose {
  if (bone.curves.length === 0) {
    return bone;
  }
  const scale: number[] | null = bone.scale === null ? null : [...bone.scale];
  const rotation: number[] | null = bone.rotation === null ? null : [...bone.rotation];
  const translation: number[] | null = bone.translation === null ? null : [...bone.translation];
  for (const curve of bone.curves) {
    const value = curveValueAt(curve, frame);
    const [part, index] = curve.target < 16 ? [scale, (curve.target - 4) / 4] : curve.target < 32 ? [translation, (curve.target - 16) / 4] : [rotation, (curve.target - 32) / 4];
    if (part !== null && Number.isInteger(index) && index >= 0 && index < part.length) {
      part[index] = value;
    }
  }
  return {
    name: bone.name,
    scale: scale as Vector3 | null,
    rotation: rotation as Vector4 | null,
    translation: translation as Vector3 | null,
  };
}

/**
 * The skeletal animations of an animation file ("Model/<name>.anim.bfres.zs", for example the monkeys'
 * "Model/MonkeyAnimation.anim.bfres.zs"). In the file header, their array is at 0x58 and their count (16 bits) at
 * 0xE2. In each one (0x50 bytes): flags (32 bits) +0x04 (0x1000: Euler angles, else quaternions), name +0x08, bone
 * array +0x28 (0x38 bytes each), frame count (32 bits) +0x40, bone count (16 bits) +0x4C. In each bone: name +0x00,
 * curve array +0x08 (`readCurve`), base values +0x10, flags (32 bits) +0x28, curve count (8 bits) +0x2E. The base
 * values are the bone's values at the first frame (measured: 533 of the 541 curves of plain floats of the monkeys
 * start at them, the 8 others a whole turn away), one after the other for the parts its flags give: scale (0x08, 3
 * floats), rotation (0x10, 4 floats), translation (0x20, 3 floats).
 */
export function readSkeletalAnimations(bytes: Uint8Array): BfresSkeletalAnimation[] {
  const file = new FileView(bytes);
  const magic = String.fromCharCode(...file.slice(0, 8));
  if (magic !== "FRES    ") {
    throw new Error(`This is not a BFRES file: it starts with "${magic}".`);
  }
  const count = file.u16(0xe2);
  const first = count === 0 ? 0 : file.block(0x58, "FSKA");
  return Array.from({ length: count }, (_, index): BfresSkeletalAnimation => {
    const at = first + SKELETAL_ANIMATION_SIZE * index;
    const boneCount = file.u16(at + 0x4c);
    const bonesAt = boneCount === 0 ? 0 : file.offset(at + 0x28);
    let skippedCurves = 0;
    const bones = Array.from({ length: boneCount }, (_, bone): BfresBoneAnimation => {
      const boneAt = bonesAt + BONE_ANIMATION_SIZE * bone;
      const flags = file.u32(boneAt + 0x28);
      let value = file.offset(boneAt + 0x10);
      const take = <T>(flag: number, floats: number, read: (where: number) => T): T | null => {
        if ((flags & flag) === 0 || value === 0) {
          return null;
        }
        const found = read(value);
        value += 4 * floats;
        return found;
      };
      const scale = take(BASE_SCALE, 3, (where) => file.vector3(where));
      const rotation = take(BASE_ROTATION, 4, (where) => file.vector4(where));
      const translation = take(BASE_TRANSLATION, 3, (where) => file.vector3(where));
      const curveCount = file.u8(boneAt + 0x2e);
      const curvesAt = curveCount === 0 ? 0 : file.offset(boneAt + 0x08);
      const curves: BfresAnimationCurve[] = [];
      for (let curve = 0; curve < curveCount; curve++) {
        const read = readCurve(file, curvesAt + CURVE_SIZE * curve);
        if (read === null) {
          skippedCurves++;
        } else {
          curves.push(read);
        }
      }
      return { name: file.string(boneAt), scale, rotation, translation, curves };
    });
    const rotation = (file.u32(at + 0x04) & EULER_ROTATION_FLAG) !== 0 ? "euler" : "quaternion";
    return { name: file.string(at + 0x08), frameCount: file.u32(at + 0x40), rotation, bones, skippedCurves };
  });
}

/** The skeletal animations of an animation file, each with the pose of its first frame (`readSkeletalAnimations`). */
export function readSkeletalAnimationPoses(bytes: Uint8Array): BfresAnimationPose[] {
  return readSkeletalAnimations(bytes).map((animation) => ({
    name: animation.name,
    frameCount: animation.frameCount,
    rotation: animation.rotation,
    bones: animation.bones.map(({ name, scale, rotation, translation }) => ({ name, scale, rotation, translation })),
  }));
}

/** Converts a half-precision float (16 bits) to a number. */
export function halfToNumber(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 0x1f;
  const fraction = bits & 0x3ff;
  if (exponent === 0) {
    return sign * fraction * 2 ** -24;
  }
  if (exponent === 0x1f) {
    return fraction === 0 ? sign * Infinity : NaN;
  }
  return sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

/**
 * Decodes one attribute for every vertex: `componentCount` numbers per vertex. Normalized formats give 0..1 (unorm)
 * or -1..1 (snorm); integer formats give whole numbers. The packed 10-10-10-2 layout gives 4 numbers (the last one
 * on 2 bits).
 */
export function readVertexAttribute(attribute: BfresVertexAttribute, vertexCount: number): Float32Array {
  const { format, buffer, stride, offset } = attribute;
  const count = format.componentCount;
  const values = new Float32Array(vertexCount * count);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const at = vertex * stride + offset;
    const out = vertex * count;
    if (format.componentBits === 0) {
      const packed = view.getUint32(at, true);
      for (let component = 0; component < 3; component++) {
        const raw = (packed >> (10 * component)) & 0x3ff;
        values[out + component] = format.numberKind === "snorm" ? Math.max(-1, ((raw << 22) >> 22) / 511) : format.numberKind === "unorm" ? raw / 1023 : raw;
      }
      const last = (packed >>> 30) & 3;
      values[out + 3] = format.numberKind === "snorm" ? Math.max(-1, ((last << 30) >> 30)) : format.numberKind === "unorm" ? last / 3 : last;
      continue;
    }
    for (let component = 0; component < count; component++) {
      values[out + component] = readComponent(view, at + (component * format.componentBits) / 8, format);
    }
  }
  return values;
}

function readComponent(view: DataView, at: number, format: AttributeFormat): number {
  switch (format.componentBits) {
    case 8:
      switch (format.numberKind) {
        case "unorm":
          return view.getUint8(at) / 255;
        case "snorm":
          return Math.max(-1, view.getInt8(at) / 127);
        case "uint":
          return view.getUint8(at);
        case "float":
          throw new Error("An 8-bit float attribute is not possible.");
      }
    case 16:
      switch (format.numberKind) {
        case "unorm":
          return view.getUint16(at, true) / 65535;
        case "snorm":
          return Math.max(-1, view.getInt16(at, true) / 32767);
        case "uint":
          return view.getUint16(at, true);
        case "float":
          return halfToNumber(view.getUint16(at, true));
      }
    case 32:
      switch (format.numberKind) {
        case "float":
          return view.getFloat32(at, true);
        case "uint":
          return view.getUint32(at, true);
        case "unorm":
          return view.getUint32(at, true) / 0xffffffff;
        case "snorm":
          return Math.max(-1, view.getInt32(at, true) / 0x7fffffff);
      }
  }
  throw new Error(`Unsupported attribute format 0x${format.code.toString(16)}.`);
}
