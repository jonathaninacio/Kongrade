/**
 * Finds the size of a compressed file once it is decompressed, without decompressing it.
 *
 * A Zstandard file starts with 4 fixed bytes, then a byte that says which fields come after it. One of these fields is
 * the size. The public description of the format is RFC 8878.
 */

const SIGNATURE = [0x28, 0xb5, 0x2f, 0xfd] as const;
/** The first byte after the signature. Its bits say which fields come next. */
const FIELDS_BYTE = SIGNATURE.length;
const HAS_ONE_SEGMENT = 0b0010_0000;
/** How many bytes the size takes, and how many the dictionary takes. Two bits choose one of the four. */
const SIZE_BYTES = [0, 2, 4, 8] as const;
const DICTIONARY_BYTES = [0, 1, 2, 4] as const;
/** A size on 2 bytes counts from this number, because a smaller one goes on 1 byte. */
const TWO_BYTES_START = 256;

/** How much of a file must be read to find its size. */
export const ZSTD_HEADER_BYTES = 18;

/** `start` is the first bytes of the file. Null: the file does not say its size, or it is not compressed. */
export function zstdFrameContentSize(start: Uint8Array): number | null {
  const fields = start[FIELDS_BYTE];
  if (fields === undefined || SIGNATURE.some((byte, index) => start[index] !== byte)) {
    return null;
  }
  const hasOneSegment = (fields & HAS_ONE_SEGMENT) !== 0;
  const sizeBytes = SIZE_BYTES[fields >> 6] ?? 0;
  const usedBytes = sizeBytes === 0 && hasOneSegment ? 1 : sizeBytes;
  // A file that is not in one segment has one more byte, for the size of its window.
  const place = FIELDS_BYTE + 1 + (hasOneSegment ? 0 : 1) + (DICTIONARY_BYTES[fields & 0b11] ?? 0);
  if (usedBytes === 0 || start.length < place + usedBytes) {
    return null;
  }
  const size = start.subarray(place, place + usedBytes).reduceRight((total, byte) => total * 256 + byte, 0);
  return usedBytes === 2 ? size + TWO_BYTES_START : size;
}
