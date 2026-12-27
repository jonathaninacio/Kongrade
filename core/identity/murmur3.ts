/**
 * MurmurHash3, the 32-bit version. The game gives the cases of its save this kind of name. The case of a banana, for
 * example, has the hash of the banana's Guid.
 *
 * The algorithm fixes every number of this file.
 */

const BLOCK_BYTES = 4;
const BLOCK_FACTORS = [0xcc9e2d51, 0x1b873593] as const;
const BLOCK_TURN = 15;
const HASH_TURN = 13;
const HASH_FACTOR = 5;
const HASH_ADDED = 0xe6546b64;
/** The last mixing multiplies by the first factor, then by the second one. */
const LAST_FACTORS = [0x85ebca6b, 0xc2b2ae35] as const;

export function murmur3Text(text: string, seed = 0): number {
  return murmur3(new TextEncoder().encode(text), seed);
}

export function murmur3(data: Uint8Array, seed = 0): number {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const lastBytes = data.length - (data.length % BLOCK_BYTES);
  let hash = seed >>> 0;
  for (let at = 0; at < lastBytes; at += BLOCK_BYTES) {
    hash = rotateLeft(hash ^ mixedBlock(view.getUint32(at, true)), HASH_TURN);
    hash = (Math.imul(hash, HASH_FACTOR) + HASH_ADDED) >>> 0;
  }
  // The bytes that do not fill a block are mixed as a block that ends with zeros. Without any, this block changes
  // nothing.
  hash ^= mixedBlock(littleEndianNumber(data.subarray(lastBytes)));
  return lastMixing(hash ^ data.length);
}

function mixedBlock(block: number): number {
  return Math.imul(rotateLeft(Math.imul(block, BLOCK_FACTORS[0]), BLOCK_TURN), BLOCK_FACTORS[1]);
}

/** Makes each bit of the hash depend on all the others. */
function lastMixing(hash: number): number {
  let mixed = hash ^ (hash >>> 16);
  mixed = Math.imul(mixed, LAST_FACTORS[0]);
  mixed ^= mixed >>> 13;
  mixed = Math.imul(mixed, LAST_FACTORS[1]);
  mixed ^= mixed >>> 16;
  return mixed >>> 0;
}

function littleEndianNumber(bytes: Uint8Array): number {
  return bytes.reduceRight((number, byte) => (number << 8) | byte, 0);
}

function rotateLeft(value: number, count: number): number {
  return ((value << count) | (value >>> (32 - count))) >>> 0;
}
