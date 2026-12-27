/** Checks the picture that a package can have. Kongrade Patcher shows it on the card of the mod. */

export const PREVIEW_ENTRY_NAME = "preview.png";
const MOST_BYTES = 4 * 1024 * 1024;
/** The most pixels on each side. The pictures that the editor makes are much smaller. */
const LONGEST_SIDE = 4096;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The first part of a PNG file, "IHDR". It has 13 bytes, and says how large the picture is. */
const SIZE_PART = { lengthAt: 8, length: 13, nameAt: 12, name: 0x49484452, widthAt: 16, heightAt: 20, end: 24 } as const;

/** Stops with an error when `bytes` is not a PNG picture, or when it is too large. */
export function checkPreview(bytes: Uint8Array): void {
  if (bytes.length > MOST_BYTES) {
    throw new Error(`The preview is too large (${bytes.length} bytes; at most ${MOST_BYTES}).`);
  }
  if (!PNG_SIGNATURE.every((value, index) => bytes[index] === value)) {
    throw new Error(`"${PREVIEW_ENTRY_NAME}" must be a PNG picture.`);
  }
  // A small file can have a picture of billions of pixels. Showing it would freeze the window.
  const { width, height } = pngSize(bytes);
  if (!isAllowedSide(width) || !isAllowedSide(height)) {
    throw new Error(`The preview must be a picture of 1 to ${LONGEST_SIDE} points on each side.`);
  }
}

function isAllowedSide(pixels: number): boolean {
  return pixels >= 1 && pixels <= LONGEST_SIDE;
}

/** The size that a PNG file gives, or 0 × 0 when the file does not start as it should. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hasSize = bytes.length >= SIZE_PART.end &&
    view.getUint32(SIZE_PART.lengthAt) === SIZE_PART.length &&
    view.getUint32(SIZE_PART.nameAt) === SIZE_PART.name;
  return hasSize ? { width: view.getUint32(SIZE_PART.widthAt), height: view.getUint32(SIZE_PART.heightAt) } : { width: 0, height: 0 };
}
