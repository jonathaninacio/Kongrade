/**
 * Reads and writes STL files. An STL file is a 3D model made of triangles, without materials. All the programs that
 * make 3D models can write one.
 *
 * There are two forms. The binary one has a header, the number of its triangles, then the triangles. The text one has a
 * line "vertex x y z" for each corner.
 *
 * The triangles are a list of numbers, 9 for each one: X, Y and Z of its three corners. The file also has the direction
 * that each triangle faces, but it is not read: the corners are enough to find it.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

/** The most triangles that a model can have. A file can come from anyone, and it must not fill the memory. */
const STL_MAX_TRIANGLES = 4_000_000;

/** The binary form: the size of its header, then the places in a triangle. All the sizes are in bytes. */
const HEADER = { size: 84, triangleCount: 80, textLength: 80 } as const;
const TRIANGLE = { size: 50, direction: 0, corners: 12 } as const;
const NUMBER_SIZE = 4;
const NUMBERS_PER_TRIANGLE = 9;
/** How much of a file is read to know if it is the text form. */
const TEXT_START = 512;
const VERTEX = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function binarySize(triangleCount: number): number {
  return HEADER.size + triangleCount * TRIANGLE.size;
}

export function readStl(bytes: Uint8Array): Float32Array {
  const triangles = isTextForm(bytes) ? readTextForm(bytes) : readBinaryForm(bytes);
  if (!triangles.every(Number.isFinite)) {
    throw new Error("This STL file holds a corner that is not a number.");
  }
  return triangles;
}

/**
 * The text form starts with "solid". But a binary header can also start with this word: the size of the file then tells
 * which form it is.
 */
function isTextForm(bytes: Uint8Array): boolean {
  const start = new TextDecoder("latin1").decode(bytes.subarray(0, TEXT_START));
  if (!/^\s*solid/i.test(start) || !/facet/i.test(start)) {
    return false;
  }
  const isBinary = bytes.length >= HEADER.size && bytes.length === binarySize(viewOf(bytes).getUint32(HEADER.triangleCount, true));
  return !isBinary;
}

function checkTriangleCount(count: number): void {
  if (count === 0) {
    throw new Error("This STL file holds no triangle.");
  }
  if (count > STL_MAX_TRIANGLES) {
    throw new Error(`This STL file holds ${count} triangles: ${STL_MAX_TRIANGLES} at most.`);
  }
}

function readTextForm(bytes: Uint8Array): Float32Array {
  const corners = [...new TextDecoder("latin1").decode(bytes).matchAll(VERTEX)];
  if (corners.length % 3 !== 0) {
    throw new Error("This text STL file has a triangle without its three corners.");
  }
  checkTriangleCount(corners.length / 3);
  return Float32Array.from(corners.flatMap(([, x, y, z]) => [Number(x), Number(y), Number(z)]));
}

function readBinaryForm(bytes: Uint8Array): Float32Array {
  if (bytes.length < HEADER.size) {
    throw new Error("This is not an STL file: it is too short.");
  }
  const view = viewOf(bytes);
  const count = view.getUint32(HEADER.triangleCount, true);
  checkTriangleCount(count);
  if (bytes.length < binarySize(count)) {
    throw new Error(`This STL file says it holds ${count} triangles, but it is too short for them.`);
  }
  const triangles = new Float32Array(count * NUMBERS_PER_TRIANGLE);
  for (let index = 0; index < triangles.length; index++) {
    const corners = binarySize(Math.floor(index / NUMBERS_PER_TRIANGLE)) + TRIANGLE.corners;
    triangles[index] = view.getFloat32(corners + NUMBER_SIZE * (index % NUMBERS_PER_TRIANGLE), true);
  }
  return triangles;
}

/** Writes the binary form. `header` is a text at the start of the file, that programs can show. */
export function writeStl(triangles: Float32Array, header = "Kongrade Editor"): Uint8Array {
  if (triangles.length % NUMBERS_PER_TRIANGLE !== 0) {
    throw new Error("Triangles are 9 numbers each.");
  }
  const count = triangles.length / NUMBERS_PER_TRIANGLE;
  const bytes = new Uint8Array(binarySize(count));
  bytes.set(new TextEncoder().encode(header.slice(0, HEADER.textLength)));
  const view = viewOf(bytes);
  view.setUint32(HEADER.triangleCount, count, true);
  const writeNumbers = (place: number, numbers: Iterable<number>): void => {
    [...numbers].forEach((number, index) => view.setFloat32(place + NUMBER_SIZE * index, number, true));
  };
  for (let index = 0; index < count; index++) {
    const corners = triangles.subarray(index * NUMBERS_PER_TRIANGLE, (index + 1) * NUMBERS_PER_TRIANGLE);
    writeNumbers(binarySize(index) + TRIANGLE.direction, directionOf(corners));
    writeNumbers(binarySize(index) + TRIANGLE.corners, corners);
  }
  return bytes;
}

/** The direction that a triangle faces, with a length of 1. It is 0 for a triangle whose corners are on one line. */
function directionOf([ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0]: Iterable<number>): readonly number[] {
  const [ux, uy, uz] = [bx - ax, by - ay, bz - az];
  const [vx, vy, vz] = [cx - ax, cy - ay, cz - az];
  const direction = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.hypot(...direction);
  return length > 0 ? direction.map((number) => number / length) : direction;
}
