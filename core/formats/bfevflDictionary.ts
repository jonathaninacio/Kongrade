/**
 * The name dictionaries ("DIC " blocks) of the game's EventFlow files (core/formats/bfevfl.ts).
 *
 * A dictionary lists names so that the game can find one quickly. It is a radix tree (a Patricia tree): each entry
 * tests one bit of the name and goes left (bit 0) or right (bit 1). Entry 0 is the root, with no name and bit -1. The
 * bits of a name are counted from its LAST byte: bit 0 is the lowest bit of the last byte, bit 8 the lowest bit of the
 * byte before it, and so on; a bit past the start of the name is 0.
 *
 * To add a name, the builder walks down from the root while the tested bits grow, which ends on the entry nearest to the
 * new name. The first bit where the two names differ is the new entry's bit. The new entry is put just under the last
 * entry whose bit is smaller; one of its two branches points to itself (the side of its own bit), the other to the entry
 * that was there. A branch that points back up (to an entry whose bit is not larger) ends a search.
 *
 * Built so, the dictionaries are identical to the game's (checked on the entry point dictionaries of all its
 * flowcharts).
 */

/** One entry of a dictionary as stored: the bit it tests, its two branches, and its name ("" for the root). */
export interface DictionaryEntry {
  readonly bit: number;
  readonly left: number;
  readonly right: number;
  readonly name: string;
}

/** The size of one stored entry: bit (4 bytes), left and right (2 bytes each), name pointer (8 bytes). */
export const DICTIONARY_ENTRY_SIZE = 16;
/** Where the entries start in a dictionary block: the magic "DIC " (4 bytes), then the name count (4 bytes). */
export const DICTIONARY_ENTRIES_OFFSET = 8;
/** The bit of the root entry: smaller than every real bit. */
const ROOT_BIT = -1;
const BITS_PER_BYTE = 8;

const encoder = new TextEncoder();

/** The bit `bit` of a name, counted from its last byte (see the file's header). */
function bitOfName(name: Uint8Array, bit: number): number {
  const byteFromEnd = Math.floor(bit / BITS_PER_BYTE);
  const byte = name[name.length - 1 - byteFromEnd];
  return byte === undefined ? 0 : (byte >> (bit % BITS_PER_BYTE)) & 1;
}

/** The branch of `entry` that a name with `key` bits takes. */
function branchFor(entry: DictionaryEntry, key: Uint8Array): number {
  return bitOfName(key, entry.bit) === 1 ? entry.right : entry.left;
}

/** The first bit where two names differ; throws when the names are the same. */
function firstDifferentBit(first: Uint8Array, second: Uint8Array, name: string): number {
  const lastBit = Math.max(first.length, second.length) * BITS_PER_BYTE;
  for (let bit = 0; bit <= lastBit; bit++) {
    if (bitOfName(first, bit) !== bitOfName(second, bit)) {
      return bit;
    }
  }
  throw new Error(`The name "${name}" is twice in the same dictionary.`);
}

/** Builds the entries of a dictionary for these names, root first, the names in their given order. */
export function buildDictionary(names: readonly string[]): DictionaryEntry[] {
  const entries: { bit: number; left: number; right: number; name: string }[] = [{ bit: ROOT_BIT, left: 0, right: 0, name: "" }];
  const entryAt = (index: number): { bit: number; left: number; right: number; name: string } => {
    const entry = entries[index];
    if (entry === undefined) {
      throw new Error(`Dictionary entry ${index} does not exist.`);
    }
    return entry;
  };
  for (const name of names) {
    const key = encoder.encode(name);
    // The nearest entry: walk down from the root while the tested bits grow.
    let parent = entryAt(0);
    let child = entryAt(parent.left);
    while (parent.bit < child.bit) {
      parent = child;
      child = entryAt(branchFor(child, key));
    }
    const bit = firstDifferentBit(key, encoder.encode(child.name), name);
    // Where the new entry goes: just under the last entry whose bit is smaller than its own.
    let above = 0;
    let below = entryAt(0).left;
    while (entryAt(above).bit < entryAt(below).bit && entryAt(below).bit < bit) {
      above = below;
      below = branchFor(entryAt(below), key);
    }
    const index = entries.length;
    entries.push(bitOfName(key, bit) === 1 ? { bit, left: below, right: index, name } : { bit, left: index, right: below, name });
    const aboveEntry = entryAt(above);
    if (above === 0 || bitOfName(key, aboveEntry.bit) === 0) {
      aboveEntry.left = index;
    } else {
      aboveEntry.right = index;
    }
  }
  return entries;
}

/** Finds a name in dictionary entries the way the game does; the index of its entry, or null. */
export function findInDictionary(entries: readonly DictionaryEntry[], name: string): number | null {
  const key = encoder.encode(name);
  const root = entries[0];
  if (root === undefined) {
    return null;
  }
  let parentBit = root.bit;
  let index = root.left;
  let entry = entries[index];
  while (entry !== undefined && parentBit < entry.bit) {
    parentBit = entry.bit;
    index = branchFor(entry, key);
    entry = entries[index];
  }
  return entry !== undefined && index !== 0 && entry.name === name ? index : null;
}
