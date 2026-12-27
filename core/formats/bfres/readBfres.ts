/**
 * Reads the 3D models of the game. The model of an object is in "Model/<name>.<name>.bfres.zs". It has a skeleton,
 * materials and shapes. Its textures are not in it: each one is a file of its own (`readBntx.ts`).
 *
 * The numbers of the vertices stay as the file has them. `readVertexAttribute` reads the ones that are needed.
 */

import { alignUp, type BfresBytes, openBfres, PLACE_SIZE, placesOf } from "./bfresFile.ts";
import {
  ATTRIBUTE,
  BONE,
  BUFFER_ALIGNMENT,
  BUFFER_ENTRY_SIZE,
  HAS_ANGLES,
  HEADER,
  MATERIAL,
  MESH,
  MESH_DATA,
  MESH_PART,
  MODEL,
  SHAPE,
  SKELETON,
  VERTEX_BUFFER,
} from "./bfresLayout.ts";
import { readMaterialSettings } from "./materialSettings.ts";
import type { BfresBone, BfresFile, BfresMaterial, BfresMesh, BfresModel, BfresShape, BfresSkeleton, BfresVertexAttribute } from "./modelTypes.ts";
import { attributeFormat } from "./vertexAttributes.ts";

/** The number of a bone that does not exist. */
const NO_BONE = 0xffff;
/** The only way to draw that the models use. */
const TRIANGLES = 3;
/** The size in bytes of a number of vertex, by its format. */
const INDEX_SIZES: ReadonlyMap<number, 2 | 4> = new Map([[1, 2], [2, 4]]);

export function readBfres(bytes: Uint8Array): BfresFile {
  const file = openBfres(bytes);
  const meshData = file.placeAt(HEADER.meshData);
  const dataStart = meshData === 0 ? 0 : file.placeAt(meshData + MESH_DATA.start);
  const models = partsAt(file, HEADER.models, "FMDL", file.u16(HEADER.modelCount), MODEL.size);
  return { version: file.u32(HEADER.version), models: models.map((model) => readModel(file, model, dataStart)) };
}

/** The places of the parts that a list has. The first one starts with these 4 letters. */
function partsAt(file: BfresBytes, at: number, signature: string, count: number, size: number): number[] {
  return count === 0 ? [] : placesOf(file.partAt(at, signature), count, size);
}

function readModel(file: BfresBytes, model: number, dataStart: number): BfresModel {
  const skeleton = readSkeleton(file, file.partAt(model + MODEL.skeleton, "FSKL"));
  const buffers = partsAt(file, model + MODEL.vertexBuffers, "FVTX", file.u16(model + MODEL.vertexBufferCount), VERTEX_BUFFER.size);
  const vertices = buffers.map((buffer) => readVertices(file, buffer, dataStart));
  const materials = partsAt(file, model + MODEL.materials, "FMAT", file.u16(model + MODEL.materialCount), MATERIAL.size);
  const shapes = partsAt(file, model + MODEL.shapes, "FSHP", file.u16(model + MODEL.shapeCount), SHAPE.size);
  return {
    name: file.textAt(model + MODEL.name),
    skeleton,
    materials: materials.map((material) => readMaterial(file, material)),
    shapes: shapes.map((shape) => readShape(file, shape, vertices, dataStart)),
  };
}

function readSkeleton(file: BfresBytes, skeleton: number): BfresSkeleton {
  const bones = placesOf(file.placeAt(skeleton + SKELETON.bones), file.u16(skeleton + SKELETON.boneCount), BONE.size);
  const smoothMatrixCount = file.u16(skeleton + SKELETON.smoothMatrixCount);
  const matrixCount = smoothMatrixCount + file.u16(skeleton + SKELETON.rigidMatrixCount);
  return {
    rotation: (file.u32(skeleton + SKELETON.flags) & HAS_ANGLES) !== 0 ? "euler" : "quaternion",
    bones: bones.map((bone) => readBone(file, bone)),
    matrixToBone: placesOf(file.placeAt(skeleton + SKELETON.matrixBones), matrixCount, 2).map((at) => file.u16(at)),
    smoothMatrixCount,
  };
}

function readBone(file: BfresBytes, bone: number): BfresBone {
  const parent = file.u16(bone + BONE.parent);
  return {
    name: file.textAt(bone + BONE.name),
    parentIndex: parent === NO_BONE ? -1 : parent,
    smoothMatrixIndex: file.i16(bone + BONE.smoothMatrix),
    rigidMatrixIndex: file.i16(bone + BONE.rigidMatrix),
    scale: file.vector3(bone + BONE.scale),
    rotation: file.vector4(bone + BONE.rotation),
    translation: file.vector3(bone + BONE.translation),
  };
}

function readMaterial(file: BfresBytes, material: number): BfresMaterial {
  const textures = placesOf(file.placeAt(material + MATERIAL.textures), file.u8(material + MATERIAL.textureCount), PLACE_SIZE);
  return {
    name: file.textAt(material + MATERIAL.name),
    textureNames: textures.map((at) => file.textAt(at)),
    samplerNames: file.namesAt(material + MATERIAL.samplers),
    renderInfo: readMaterialSettings(file, material),
  };
}

/** The vertices of a shape. */
interface Vertices {
  readonly vertexCount: number;
  readonly attributes: readonly BfresVertexAttribute[];
}

function readVertices(file: BfresBytes, vertexBuffer: number, dataStart: number): Vertices {
  const vertexCount = file.u32(vertexBuffer + VERTEX_BUFFER.vertexCount);
  const buffers = readBuffers(file, vertexBuffer, dataStart);
  const attributes = placesOf(file.placeAt(vertexBuffer + VERTEX_BUFFER.attributes), file.u8(vertexBuffer + VERTEX_BUFFER.attributeCount), ATTRIBUTE.size);
  return { vertexCount, attributes: attributes.map((attribute) => readAttribute(file, attribute, buffers, vertexCount)) };
}

type VertexBytes = Pick<BfresVertexAttribute, "buffer" | "stride">;

/** The buffers of the vertices. They follow each other in the data. */
function readBuffers(file: BfresBytes, vertexBuffer: number, dataStart: number): VertexBytes[] {
  const sizes = file.placeAt(vertexBuffer + VERTEX_BUFFER.sizes);
  const strides = file.placeAt(vertexBuffer + VERTEX_BUFFER.strides);
  let start = dataStart + file.u32(vertexBuffer + VERTEX_BUFFER.dataStart);
  return placesOf(0, file.u8(vertexBuffer + VERTEX_BUFFER.bufferCount), BUFFER_ENTRY_SIZE).map((entry) => {
    const size = file.u32(sizes + entry);
    const buffer = file.slice(start, size);
    start += alignUp(size, BUFFER_ALIGNMENT);
    return { buffer, stride: file.u32(strides + entry) };
  });
}

function readAttribute(file: BfresBytes, attribute: number, buffers: readonly VertexBytes[], vertexCount: number): BfresVertexAttribute {
  const name = file.textAt(attribute + ATTRIBUTE.name);
  const format = attributeFormat((file.u8(attribute + ATTRIBUTE.numberKind) << 8) | file.u8(attribute + ATTRIBUTE.layout));
  const offset = file.u16(attribute + ATTRIBUTE.start);
  const bufferIndex = file.u16(attribute + ATTRIBUTE.buffer);
  const bytes = buffers[bufferIndex];
  if (bytes === undefined) {
    throw new Error(`Attribute "${name}" uses buffer ${bufferIndex}, but the vertex buffer has ${buffers.length}.`);
  }
  const end = offset + format.byteSize;
  if (end > bytes.stride || bytes.stride * Math.max(0, vertexCount - 1) + end > bytes.buffer.length) {
    throw new Error(`Attribute "${name}" does not fit in its buffer.`);
  }
  return { name, format, buffer: bytes.buffer, stride: bytes.stride, offset };
}

function readShape(file: BfresBytes, shape: number, vertices: readonly Vertices[], dataStart: number): BfresShape {
  const name = file.textAt(shape + SHAPE.name);
  const bufferIndex = file.u16(shape + SHAPE.vertexBuffer);
  const own = vertices[bufferIndex];
  if (own === undefined) {
    throw new Error(`Shape "${name}" uses vertex buffer ${bufferIndex}, but the model has ${vertices.length}.`);
  }
  const skinBones = placesOf(file.placeAt(shape + SHAPE.skinBones), file.u16(shape + SHAPE.skinBoneCount), 2);
  const meshes = placesOf(file.placeAt(shape + SHAPE.meshes), file.u8(shape + SHAPE.meshCount), MESH.size);
  return {
    name,
    materialIndex: file.u16(shape + SHAPE.material),
    boneIndex: file.u16(shape + SHAPE.bone),
    vertexSkinCount: file.u8(shape + SHAPE.bonesPerVertex),
    skinBoneIndices: skinBones.map((at) => file.u16(at)),
    ...own,
    meshes: meshes.map((mesh) => readMesh(file, mesh, dataStart, own.vertexCount, name)),
  };
}

function readMesh(file: BfresBytes, mesh: number, dataStart: number, vertexCount: number, shapeName: string): BfresMesh {
  const primitive = file.u32(mesh + MESH.primitive);
  if (primitive !== TRIANGLES) {
    throw new Error(`Shape "${shapeName}" uses primitive type ${primitive}; only triangle lists (3) are read.`);
  }
  const indexFormat = file.u32(mesh + MESH.indexFormat);
  const indexSize = INDEX_SIZES.get(indexFormat);
  if (indexSize === undefined) {
    throw new Error(`Shape "${shapeName}" uses index format ${indexFormat}; only 16 bits (1) and 32 bits (2) are read.`);
  }
  const start = dataStart + file.u32(mesh + MESH.dataStart);
  const firstVertex = file.u32(mesh + MESH.firstVertex);
  const indexCount = file.u32(mesh + MESH.indexCount);
  // A broken file can give any number. This checks it before the list takes its memory.
  const stored = file.slice(start, indexCount * indexSize);
  const view = new DataView(stored.buffer, stored.byteOffset, stored.byteLength);
  const indices = new Uint32Array(indexCount);
  for (let index = 0; index < indices.length; index++) {
    const vertex = (indexSize === 2 ? view.getUint16(2 * index, true) : view.getUint32(4 * index, true)) + firstVertex;
    if (vertex >= vertexCount) {
      throw new Error(`Shape "${shapeName}" uses vertex ${vertex}, but it has ${vertexCount}.`);
    }
    indices[index] = vertex;
  }
  const parts = placesOf(file.placeAt(mesh + MESH.parts), file.u16(mesh + MESH.partCount), MESH_PART.size);
  return { indices, subMeshes: parts.map((part) => ({ start: file.u32(part + MESH_PART.start) / indexSize, count: file.u32(part + MESH_PART.count) })) };
}
