/**
 * The size a Zstandard frame says its content has (its header's "Frame_Content_Size"), read from the frame's first
 * bytes without decompressing: null when the header does not say it, or the bytes are not a frame.
 * RFC 8878, 3.1.1: the magic number 0xFD2FB528, the frame header descriptor, then the window descriptor (absent for a
 * single segment), the dictionary id and the content size, little-endian.
 */

/** The most bytes a frame header takes before its content size ends (4 + 1 + 1 + 4 + 8). */
export const ZSTD_HEADER_BYTES = 18;

export function zstdFrameContentSize(head: Uint8Array): number | null {
  if (head.length < 6 || head[0] !== 0x28 || head[1] !== 0xb5 || head[2] !== 0x2f || head[3] !== 0xfd) {
    return null;
  }
  const descriptor = head[4]!;
  const contentFlag = descriptor >> 6;
  const singleSegment = (descriptor & 0x20) !== 0;
  const dictionaryBytes = [0, 1, 2, 4][descriptor & 0x03]!;
  const contentBytes = contentFlag === 0 ? (singleSegment ? 1 : 0) : [0, 2, 4, 8][contentFlag]!;
  if (contentBytes === 0) {
    return null;
  }
  const at = 5 + (singleSegment ? 0 : 1) + dictionaryBytes;
  if (head.length < at + contentBytes) {
    return null;
  }
  let size = 0;
  for (let index = contentBytes - 1; index >= 0; index--) {
    size = size * 256 + head[at + index]!;
  }
  return contentBytes === 2 ? size + 256 : size;
}
