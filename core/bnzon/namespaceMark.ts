/**
 * The mark of a mod in the names of its pieces. Two mods must not make files of the same name. The mark is a short hash
 * of the Id namespace of the mod, written with figures and letters.
 * The window of the editor reads this file, so it imports nothing.
 */

/** The two numbers of the algorithm FNV-1a, for a hash of 32 bits. */
const FNV_START = 0x811c9dc5;
const FNV_FACTOR = 0x01000193;
/** The base that uses the ten figures and the 26 letters. */
const FIGURES_AND_LETTERS = 36;

export function namespaceMark(namespace: string): string {
  let hash = FNV_START;
  for (const byte of new TextEncoder().encode(namespace)) {
    hash = Math.imul(hash ^ byte, FNV_FACTOR) >>> 0;
  }
  return hash.toString(FIGURES_AND_LETTERS);
}
