/**
 * Keeps the triangles of a 3D model in a text, because a session is a JSON file.
 *
 * A triangle is nine numbers: the three coordinates of its three corners. Each number has 4 bytes, and the text is
 * their base64.
 */

const NUMBER_BYTES = 4;
const TRIANGLE_BYTES = 9 * NUMBER_BYTES;
/** `String.fromCharCode` cannot take all the bytes of a large model at once. */
const BYTES_AT_ONCE = 0x8000;

export function encodeTriangles(triangles: Float32Array): string {
  const bytes = new Uint8Array(triangles.length * NUMBER_BYTES);
  const view = new DataView(bytes.buffer);
  triangles.forEach((value, index) => view.setFloat32(index * NUMBER_BYTES, value, true));
  let binary = "";
  for (let start = 0; start < bytes.length; start += BYTES_AT_ONCE) {
    binary += String.fromCharCode(...bytes.subarray(start, start + BYTES_AT_ONCE));
  }
  return btoa(binary);
}

/** Stops with an error when the text is not a list of triangles. */
export function decodeTriangles(text: string): Float32Array {
  const binary = atob(text);
  if (binary.length % TRIANGLE_BYTES !== 0) {
    throw new Error("A model's triangles must be 9 numbers of 4 bytes each.");
  }
  const view = new DataView(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) {
    view.setUint8(index, binary.charCodeAt(index));
  }
  return Float32Array.from({ length: binary.length / NUMBER_BYTES }, (_, index) => view.getFloat32(index * NUMBER_BYTES, true));
}
