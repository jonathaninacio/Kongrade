/**
 * A mod's own mark in the names of the pieces made for it (game file names must not clash between mods): a 32-bit hash
 * of its Id namespace, in base 36. Plain code, without dependencies (the editor's window uses it too).
 */

/** A 32-bit hash of a text in base 36 (FNV-1a): a mod's own mark in the names of the pieces made for it. */
export function namespaceMark(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}
