/**
 * MurmurHash3, 32-bit (x86), seed 0 by default: the hash of names in the game's save data list (GameDataList). For
 * example the save case of a banana is found by murmur3 of the banana's Guid.
 */

function rotateLeft(value: number, count: number): number {
  return ((value << count) | (value >>> (32 - count))) >>> 0;
}

export function murmur3(data: Uint8Array, seed = 0): number {
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  let hash = seed >>> 0;
  const blocks = Math.floor(data.length / 4);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let block = 0; block < blocks; block++) {
    let k = view.getUint32(4 * block, true);
    k = Math.imul(k, c1);
    k = rotateLeft(k, 15);
    k = Math.imul(k, c2);
    hash ^= k;
    hash = rotateLeft(hash, 13);
    hash = (Math.imul(hash, 5) + 0xe6546b64) >>> 0;
  }
  const tail = 4 * blocks;
  const remaining = data.length - tail;
  if (remaining > 0) {
    // The last 1 to 3 bytes, little-endian.
    let k = 0;
    for (let index = remaining - 1; index >= 0; index--) {
      k = (k << 8) | (data[tail + index] ?? 0);
    }
    k = Math.imul(k, c1);
    k = rotateLeft(k, 15);
    k = Math.imul(k, c2);
    hash ^= k;
  }
  hash ^= data.length;
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function murmur3Text(text: string, seed = 0): number {
  return murmur3(new TextEncoder().encode(text), seed);
}
