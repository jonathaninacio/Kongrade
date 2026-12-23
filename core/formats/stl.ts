/**
 * STL, the plain 3D model format every modelling program writes: a list of triangles, nothing else (no materials, no
 * units). Two forms:
 *   - binary: an 80-byte header, the triangle count (uint32), then 50 bytes per triangle: its normal (3 float32), its
 *     three corners (9 float32), and a 2-byte attribute;
 *   - text: "solid <name>", then "facet normal … outer loop vertex x y z (×3) endloop endfacet" per triangle.
 *
 * Triangles are kept as one Float32Array, 9 numbers per triangle (x, y, z of each corner). The normals of the file are
 * not kept: what is inside is found from the triangles themselves (core/voxel/meshPiece.ts).
 */

/** The most triangles a model may have (a file from anyone must not fill the memory). */
export const STL_MAX_TRIANGLES = 4_000_000;

const HEADER_SIZE = 80;
const RECORD_SIZE = 50;

function checkCount(count: number): void {
  if (count === 0) {
    throw new Error("This STL file holds no triangle.");
  }
  if (count > STL_MAX_TRIANGLES) {
    throw new Error(`This STL file holds ${count} triangles: ${STL_MAX_TRIANGLES} at most.`);
  }
}

function checkFinite(triangles: Float32Array): Float32Array {
  if (!triangles.every((value) => Number.isFinite(value))) {
    throw new Error("This STL file holds a corner that is not a number.");
  }
  return triangles;
}

/** Whether the bytes are a text STL ("solid", then a "facet" soon after; a binary file may also begin with "solid"). */
function isTextStl(bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 512)));
  if (!/^\s*solid/i.test(head) || !/facet/i.test(head)) {
    return false;
  }
  // A binary file whose header says "solid": its size gives it away.
  if (bytes.length >= HEADER_SIZE + 4) {
    const count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(HEADER_SIZE, true);
    if (bytes.length === HEADER_SIZE + 4 + count * RECORD_SIZE) {
      return false;
    }
  }
  return true;
}

/** Reads the triangles of an STL file, binary or text. */
export function readStl(bytes: Uint8Array): Float32Array {
  if (isTextStl(bytes)) {
    const text = new TextDecoder("latin1").decode(bytes);
    const corners = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)];
    if (corners.length % 3 !== 0) {
      throw new Error("This text STL file has a triangle without its three corners.");
    }
    checkCount(corners.length / 3);
    const triangles = new Float32Array(corners.length * 3);
    corners.forEach((corner, index) => {
      triangles[index * 3] = Number(corner[1]);
      triangles[index * 3 + 1] = Number(corner[2]);
      triangles[index * 3 + 2] = Number(corner[3]);
    });
    return checkFinite(triangles);
  }
  if (bytes.length < HEADER_SIZE + 4) {
    throw new Error("This is not an STL file: it is too short.");
  }
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = data.getUint32(HEADER_SIZE, true);
  checkCount(count);
  if (bytes.length < HEADER_SIZE + 4 + count * RECORD_SIZE) {
    throw new Error(`This STL file says it holds ${count} triangles, but it is too short for them.`);
  }
  const triangles = new Float32Array(count * 9);
  for (let triangle = 0; triangle < count; triangle++) {
    const at = HEADER_SIZE + 4 + triangle * RECORD_SIZE + 12;
    for (let value = 0; value < 9; value++) {
      triangles[triangle * 9 + value] = data.getFloat32(at + value * 4, true);
    }
  }
  return checkFinite(triangles);
}

/** Writes triangles as a binary STL (each normal computed from its corners). */
export function writeStl(triangles: Float32Array, header = "Kongrade Editor"): Uint8Array {
  if (triangles.length % 9 !== 0) {
    throw new Error("Triangles are 9 numbers each.");
  }
  const count = triangles.length / 9;
  const bytes = new Uint8Array(HEADER_SIZE + 4 + count * RECORD_SIZE);
  bytes.set(new TextEncoder().encode(header.slice(0, HEADER_SIZE)));
  const data = new DataView(bytes.buffer);
  data.setUint32(HEADER_SIZE, count, true);
  for (let triangle = 0; triangle < count; triangle++) {
    const t = triangles.subarray(triangle * 9, triangle * 9 + 9);
    const ux = (t[3] ?? 0) - (t[0] ?? 0);
    const uy = (t[4] ?? 0) - (t[1] ?? 0);
    const uz = (t[5] ?? 0) - (t[2] ?? 0);
    const vx = (t[6] ?? 0) - (t[0] ?? 0);
    const vy = (t[7] ?? 0) - (t[1] ?? 0);
    const vz = (t[8] ?? 0) - (t[2] ?? 0);
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length > 0) {
      nx /= length;
      ny /= length;
      nz /= length;
    }
    const at = HEADER_SIZE + 4 + triangle * RECORD_SIZE;
    [nx, ny, nz, ...t].forEach((value, index) => data.setFloat32(at + index * 4, value, true));
  }
  return bytes;
}
