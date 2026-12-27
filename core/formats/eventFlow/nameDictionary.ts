/**
 * Makes the dictionaries of the dialogue files. A dictionary lets the game find a name quickly in a list of names.
 *
 * It is a tree. Each entry looks at one bit of the name that is searched, and goes left when the bit is 0 and right
 * when it is 1. The first entry is the root, which has no name. The search ends when an entry leads to an entry that
 * looks at the same bit or at an earlier one.
 *
 * The bits of a name are counted from its end: bit 0 is the lowest bit of its last byte.
 */

/** An entry of a dictionary. `left` and `right` are the places of two entries. */
export interface DictionaryEntry {
  readonly bit: number;
  readonly left: number;
  readonly right: number;
  /** It is empty for the root. */
  readonly name: string;
}

/** A dictionary that is being made. */
type Tree = { -readonly [Field in keyof DictionaryEntry]: DictionaryEntry[Field] }[];

/** The bit of the root. It is lower than all the others. */
const ROOT_BIT = -1;
const ROOT = 0;

const encoder = new TextEncoder();

/** Makes the entries of a dictionary: the root, then one entry for each name, in the same order. */
export function buildDictionary(names: readonly string[]): DictionaryEntry[] {
  const tree: Tree = [{ bit: ROOT_BIT, left: ROOT, right: ROOT, name: "" }];
  names.forEach((name) => addName(tree, name));
  return tree;
}

function addName(tree: Tree, name: string): void {
  const key = encoder.encode(name);
  const nearest = entryAt(tree, nearestEntry(tree, key));
  const bit = firstDifferentBit(key, encoder.encode(nearest.name), name);
  const parent = lastEntryBefore(tree, key, bit);
  const next = nextEntry(tree, parent, key);
  const added = tree.length;
  // One side of the new entry leads to itself, and the other one to what was there.
  tree.push(bitOf(key, bit) === 1 ? { bit, left: next, right: added, name } : { bit, left: added, right: next, name });
  const side = parent !== ROOT && bitOf(key, entryAt(tree, parent).bit) === 1 ? "right" : "left";
  entryAt(tree, parent)[side] = added;
}

function entryAt(tree: Tree, index: number): Tree[number] {
  const entry = tree[index];
  if (entry === undefined) {
    throw new Error(`Dictionary entry ${index} does not exist.`);
  }
  return entry;
}

/** A bit of a name. The bits before the start of the name are 0. */
function bitOf(name: Uint8Array, bit: number): number {
  const byte = name.at(-1 - (bit >> 3)) ?? 0;
  return (byte >> (bit & 7)) & 1;
}

/** Where a search goes after an entry. The root always goes left. */
function nextEntry(tree: Tree, index: number, key: Uint8Array): number {
  const { bit, left, right } = entryAt(tree, index);
  return index !== ROOT && bitOf(key, bit) === 1 ? right : left;
}

/** Where the search of a name ends. It is the entry whose name is the nearest. */
function nearestEntry(tree: Tree, key: Uint8Array): number {
  let parent = ROOT;
  let child = nextEntry(tree, parent, key);
  while (entryAt(tree, parent).bit < entryAt(tree, child).bit) {
    parent = child;
    child = nextEntry(tree, child, key);
  }
  return child;
}

/** The last entry of the search of a name that looks at a bit before `bit`. */
function lastEntryBefore(tree: Tree, key: Uint8Array, bit: number): number {
  let parent = ROOT;
  let child = nextEntry(tree, parent, key);
  while (entryAt(tree, parent).bit < entryAt(tree, child).bit && entryAt(tree, child).bit < bit) {
    parent = child;
    child = nextEntry(tree, child, key);
  }
  return parent;
}

function firstDifferentBit(key: Uint8Array, other: Uint8Array, name: string): number {
  const bitCount = Math.max(key.length, other.length) * 8;
  for (let bit = 0; bit <= bitCount; bit++) {
    if (bitOf(key, bit) !== bitOf(other, bit)) {
      return bit;
    }
  }
  throw new Error(`The name "${name}" is twice in the same dictionary.`);
}
