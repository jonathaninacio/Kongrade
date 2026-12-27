/**
 * Writes bytes as base64. A picture is shown from a "data:" address, the only kind that the rules of the page allow.
 */

/** A call cannot take more arguments than this safely, so the bytes are turned into text part by part. */
const PART_LENGTH = 0x8000;

export function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let start = 0; start < bytes.length; start += PART_LENGTH) {
    binary += String.fromCharCode(...bytes.subarray(start, start + PART_LENGTH));
  }
  return btoa(binary);
}
