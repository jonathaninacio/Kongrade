/**
 * Where the fields are in a model file of the game (.bfres, version 10 of the format).
 *
 * Each part of the file has its list here. A place is a number of bytes from the start of the part, and `size` is the
 * size of the part. A field that leads to another part or to a text has its place in the file, on 8 bytes.
 */

/** The file itself. */
export const HEADER = {
  version: 0x08,
  nameLetters: 0x10,
  fileSize: 0x1c,
  name: 0x20,
  models: 0x28,
  modelNames: 0x30,
  skeletalAnimations: 0x58,
  boneVisibilities: 0x78,
  meshData: 0xb0,
  modelCount: 0xdc,
  skeletalAnimationCount: 0xe2,
  boneVisibilityCount: 0xe6,
} as const;

/** Leads to the bytes of the vertices and of the triangles, which are together at the end of the file. */
export const MESH_DATA = { start: 0x08 } as const;

export const MODEL = {
  name: 0x08,
  skeleton: 0x18,
  vertexBuffers: 0x20,
  shapes: 0x28,
  materials: 0x38,
  vertexBufferCount: 0x68,
  shapeCount: 0x6a,
  materialCount: 0x6c,
  size: 0x78,
} as const;

/** A list of names. The first node has none: the names start at the second one. */
export const DICTIONARY = { count: 0x04, nodes: 0x08 } as const;
export const DICTIONARY_NODE = { bit: 0x00, left: 0x04, right: 0x06, name: 0x08, size: 0x10 } as const;

export const VERTEX_BUFFER = {
  attributes: 0x08,
  sizes: 0x30,
  strides: 0x38,
  dataStart: 0x48,
  attributeCount: 0x4c,
  bufferCount: 0x4d,
  vertexCount: 0x50,
  size: 0x58,
} as const;
/** The size and the stride of a buffer are each in an entry of this size. */
export const BUFFER_ENTRY_SIZE = 0x10;
/** In the data, a buffer starts at a multiple of this number. */
export const BUFFER_ALIGNMENT = 8;

export const ATTRIBUTE = { name: 0x00, numberKind: 0x08, layout: 0x09, start: 0x0c, buffer: 0x0e, size: 0x10 } as const;

export const SHAPE = {
  name: 0x08,
  meshes: 0x18,
  skinBones: 0x20,
  material: 0x52,
  bone: 0x54,
  vertexBuffer: 0x56,
  skinBoneCount: 0x58,
  bonesPerVertex: 0x5a,
  meshCount: 0x5b,
  size: 0x60,
} as const;

export const MESH = {
  parts: 0x00,
  dataStart: 0x20,
  primitive: 0x24,
  indexFormat: 0x28,
  indexCount: 0x2c,
  firstVertex: 0x30,
  partCount: 0x34,
  size: 0x38,
} as const;
export const MESH_PART = { start: 0x00, count: 0x04, size: 0x08 } as const;

export const MATERIAL = {
  name: 0x08,
  shader: 0x10,
  textures: 0x20,
  samplers: 0x38,
  settingValues: 0x40,
  settingCounts: 0x48,
  settingStarts: 0x50,
  paramValues: 0x58,
  textureCount: 0xa3,
  size: 0xb0,
} as const;

/** The description of a shader. The materials that use the same shader share it. */
export const SHADER = { settings: 0x10, params: 0x20, settingCount: 0x48, paramCount: 0x4a } as const;
export const SETTING = { name: 0x00, kind: 0x08, size: 0x10 } as const;
export const PARAM = { name: 0x08, valueStart: 0x10, kind: 0x12, size: 0x18 } as const;

export const SKELETON = {
  flags: 0x04,
  bones: 0x10,
  matrixBones: 0x18,
  boneCount: 0x38,
  smoothMatrixCount: 0x3a,
  rigidMatrixCount: 0x3c,
} as const;
export const BONE = {
  name: 0x00,
  parent: 0x22,
  smoothMatrix: 0x24,
  rigidMatrix: 0x26,
  scale: 0x30,
  rotation: 0x3c,
  translation: 0x4c,
  size: 0x58,
} as const;
/** In the flags of a skeleton or of an animation: the rotations are three angles. Without it, they are quaternions. */
export const HAS_ANGLES = 0x1000;

export const BONE_VISIBILITY = { name: 0x08, firstValues: 0x30, boneNames: 0x38, boneCount: 0x58, size: 0x60 } as const;

export const SKELETAL_ANIMATION = { flags: 0x04, name: 0x08, bones: 0x28, frameCount: 0x40, boneCount: 0x4c, size: 0x50 } as const;
export const BONE_ANIMATION = { name: 0x00, curves: 0x08, firstValues: 0x10, flags: 0x28, curveCount: 0x2e, size: 0x38 } as const;
/** In the flags of the animation of a bone: the parts that it moves. */
export const MOVES = { scale: 0x08, rotation: 0x10, translation: 0x20 } as const;
export const CURVE = {
  frames: 0x00,
  keys: 0x08,
  flags: 0x10,
  keyCount: 0x12,
  target: 0x14,
  frameScale: 0x20,
  valueScale: 0x24,
  valueStart: 0x28,
  size: 0x30,
} as const;
