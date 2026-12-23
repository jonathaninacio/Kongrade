/**
 * Which wait an NPC plays: its row's "WaitAnim" (a whole number) is a place in a list of wait names that the game
 * keeps for each kind of NPC in its program (found 2026-12-04 in the data of "exefs/main", not in any data file):
 * for example the miner monkeys' "Wait, WaitDig, WaitDance, WaitPanic, WaitTalk, …, WaitSitting, …". Each name is a
 * command of the NPC's animation graph (core/formats/asb.ts).
 *
 * The program is read on the player's computer, never copied: "exefs/main" is an NSO file (header "NSO0"; flags
 * (32 bits) +0x0C, bit 2: the data is compressed; the data segment's place in the file, its size once read and its
 * compressed size at +0x30, +0x38 and +0x68; LZ4 blocks). A list is a run of names that start with "Wait", the first
 * one "Wait", each ending with zeros up to a multiple of 4 bytes.
 *
 * Proven in game: of two miner monkeys alike, the one given 0 ("Wait") stands, the one given 2
 * ("WaitDance") dances. (One of the game's whose row says 4, "WaitTalk", sits on the edge of a beam: the game seats it.)
 */

const DATA_COMPRESSED = 1 << 2;
const MIN_LIST_LENGTH = 3;

/** Reads an LZ4 block (no frame) that holds `size` bytes once read. */
export function decompressLz4Block(source: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let read = 0;
  let written = 0;
  const lengthFrom = (start: number): number => {
    let length = start;
    if (start === 15) {
      let more: number;
      do {
        more = source[read++] ?? 0;
        length += more;
      } while (more === 255 && read < source.length);
    }
    return length;
  };
  while (read < source.length) {
    const token = source[read++] ?? 0;
    const literals = lengthFrom(token >> 4);
    if (written + literals > size || read + literals > source.length) {
      throw new Error("This LZ4 block is broken: its literals go past its end.");
    }
    out.set(source.subarray(read, read + literals), written);
    read += literals;
    written += literals;
    if (read >= source.length) {
      break;
    }
    const distance = (source[read] ?? 0) | ((source[read + 1] ?? 0) << 8);
    read += 2;
    const length = lengthFrom(token & 15) + 4;
    const from = written - distance;
    if (distance === 0 || from < 0 || written + length > size) {
      throw new Error("This LZ4 block is broken: a copy goes outside what is read.");
    }
    for (let index = 0; index < length; index++) {
      out[written + index] = out[from + index] ?? 0;
    }
    written += length;
  }
  if (written !== size) {
    throw new Error(`This LZ4 block is broken: it gives ${written} bytes, not ${size}.`);
  }
  return out;
}

/** The data segment of an NSO program file, read. */
export function nsoDataSegment(nso: Uint8Array): Uint8Array {
  const view = new DataView(nso.buffer, nso.byteOffset, nso.byteLength);
  if (String.fromCharCode(...nso.subarray(0, 4)) !== "NSO0") {
    throw new Error("This is not an NSO program file.");
  }
  const flags = view.getUint32(0x0c, true);
  const fileOffset = view.getUint32(0x30, true);
  const size = view.getUint32(0x38, true);
  const compressedSize = view.getUint32(0x68, true);
  const stored = (flags & DATA_COMPRESSED) !== 0 ? compressedSize : size;
  if (fileOffset + stored > nso.length) {
    throw new Error("This NSO program file is broken: its data segment goes past its end.");
  }
  const segment = nso.subarray(fileOffset, fileOffset + stored);
  return (flags & DATA_COMPRESSED) !== 0 ? decompressLz4Block(segment, size) : segment.slice();
}

/** The lists of wait names in a program's data (each starting with "Wait", at least 3 names). */
export function findWaitLists(data: Uint8Array): string[][] {
  const text = new TextDecoder("latin1").decode(data);
  const lists: string[][] = [];
  const pattern = /(?:Wait[A-Za-z0-9_]*\0+){3,}/g;
  for (const match of text.matchAll(pattern)) {
    const names = match[0].split("\0").filter((name) => name !== "");
    if (names[0] === "Wait" && names.length >= MIN_LIST_LENGTH) {
      lists.push(names);
    }
  }
  return lists;
}

/**
 * The list of an NPC: the longest list whose names are all commands of its animation graph; null when none fits, or
 * when two different lists of that length fit (the editor does not guess).
 */
export function waitListFor(lists: readonly (readonly string[])[], commands: readonly string[]): readonly string[] | null {
  const known = new Set(commands);
  const fitting = lists.filter((list) => list.every((name) => known.has(name)));
  const longest = Math.max(0, ...fitting.map((list) => list.length));
  const best = fitting.filter((list) => list.length === longest);
  const distinct = new Set(best.map((list) => list.join("\n")));
  return distinct.size === 1 ? (best[0] ?? null) : null;
}
