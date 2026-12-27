/**
 * Reads the numbers of the vertices of a model.
 */

import type { AttributeFormat, AttributeNumberKind, BfresVertexAttribute } from "./modelTypes.ts";

const NUMBER_KINDS: ReadonlyMap<number, AttributeNumberKind> = new Map([[1, "unorm"], [2, "snorm"], [3, "uint"], [5, "float"]]);

/** How many numbers a format has, and how many bits each one takes. With 0 bits, they are packed in 32 bits. */
const LAYOUTS: ReadonlyMap<number, readonly [number, number]> = new Map([
  [0x02, [1, 8]],
  [0x09, [2, 8]],
  [0x0b, [4, 8]],
  [0x0e, [4, 0]],
  [0x12, [2, 16]],
  [0x15, [4, 16]],
  [0x17, [2, 32]],
  [0x18, [3, 32]],
]);
const PACKED_BYTES = 4;

/** The format that has this number in the file. The high byte is the kind of its numbers. */
export function attributeFormat(code: number): AttributeFormat {
  const numberKind = NUMBER_KINDS.get(code >> 8);
  const layout = LAYOUTS.get(code & 0xff);
  if (numberKind === undefined || layout === undefined) {
    throw new Error(`Unknown vertex attribute format 0x${code.toString(16).padStart(4, "0")}.`);
  }
  const [componentCount, componentBits] = layout;
  return { code, numberKind, componentCount, componentBits, byteSize: componentBits === 0 ? PACKED_BYTES : (componentCount * componentBits) / 8 };
}

/** The number that a float of 16 bits gives. */
export function halfToNumber(bits: number): number {
  const sign = (bits & 0x8000) !== 0 ? -1 : 1;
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

/** Reads a number of an attribute at a place. */
type NumberReader = (view: DataView, at: number) => number;

/** The readers by kind, and then by number of bits. */
const READERS: Readonly<Record<AttributeNumberKind, ReadonlyMap<number, NumberReader>>> = {
  unorm: new Map<number, NumberReader>([
    [8, (view, at) => view.getUint8(at) / 0xff],
    [16, (view, at) => view.getUint16(at, true) / 0xffff],
    [32, (view, at) => view.getUint32(at, true) / 0xffffffff],
  ]),
  snorm: new Map<number, NumberReader>([
    [8, (view, at) => Math.max(-1, view.getInt8(at) / 0x7f)],
    [16, (view, at) => Math.max(-1, view.getInt16(at, true) / 0x7fff)],
    [32, (view, at) => Math.max(-1, view.getInt32(at, true) / 0x7fffffff)],
  ]),
  uint: new Map<number, NumberReader>([
    [8, (view, at) => view.getUint8(at)],
    [16, (view, at) => view.getUint16(at, true)],
    [32, (view, at) => view.getUint32(at, true)],
  ]),
  float: new Map<number, NumberReader>([
    [16, (view, at) => halfToNumber(view.getUint16(at, true))],
    [32, (view, at) => view.getFloat32(at, true)],
  ]),
};

/** Reads an attribute for all the vertices. The numbers of the first vertex come first, then the ones of the second. */
export function readVertexAttribute({ format, buffer, stride, offset }: BfresVertexAttribute, vertexCount: number): Float32Array {
  const { componentBits, componentCount, numberKind } = format;
  const read = componentBits === 0 ? undefined : READERS[numberKind].get(componentBits);
  if (read === undefined && componentBits !== 0) {
    throw new Error(`Unsupported attribute format 0x${format.code.toString(16)}.`);
  }
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const values = new Float32Array(vertexCount * componentCount);
  let index = 0;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const start = vertex * stride + offset;
    for (let component = 0; component < componentCount; component++) {
      values[index] = read === undefined
        ? packedNumber(view.getUint32(start, true), component, numberKind)
        : read(view, start + (component * componentBits) / 8);
      index++;
    }
  }
  return values;
}

/** One of the four numbers that are packed in 32 bits. The first three have 10 bits, and the last one has 2. */
function packedNumber(packed: number, component: number, kind: AttributeNumberKind): number {
  return packedPart(packed, 10 * component, component < 3 ? 10 : 2, kind);
}

function packedPart(packed: number, start: number, size: number, kind: AttributeNumberKind): number {
  const unused = 32 - size;
  const raw = (packed << (unused - start)) >>> unused;
  if (kind === "snorm") {
    return Math.max(-1, ((raw << unused) >> unused) / ((1 << (size - 1)) - 1));
  }
  return kind === "unorm" ? raw / ((1 << size) - 1) : raw;
}
