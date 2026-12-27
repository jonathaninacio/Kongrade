/**
 * A dialogue file that is being written.
 *
 * A pointer often leads to something that is not written yet. So the places of the pointers are kept, and their values
 * are written at the end.
 */

import { ByteWriter } from "../../binary/ByteWriter.ts";
import {
  BLOCK_ALIGNMENT,
  DICTIONARY,
  DICTIONARY_ENTRY,
  DICTIONARY_MAGIC,
  POINTER_LIST,
  POINTER_LIST_MAGIC,
  POINTER_SIZE,
  TEXT_ALIGNMENT,
  TEXT_LENGTH_SIZE,
  TEXTS,
  TEXTS_MAGIC,
} from "./eventFlowLayout.ts";
import { buildDictionary } from "./nameDictionary.ts";

const encoder = new TextEncoder();

/** A thing that a pointer leads to. Its place is known once it is written. */
interface Target {
  place: number | undefined;
}

export class EventFlowOutput {
  readonly bytes = new ByteWriter();
  readonly #pointers: { readonly at: number; readonly target: Target }[] = [];
  /** The texts, in the order of the file. Each one is there only once, and the empty text comes first. */
  readonly #texts = new Map<string, Target>([["", { place: undefined }]]);
  readonly #laterBlocks: (() => void)[] = [];

  /** Starts a block of `size` bytes, and gives its place. */
  startBlock(size: number): number {
    this.bytes.alignTo(BLOCK_ALIGNMENT);
    return this.bytes.reserve(size);
  }

  writeMagic(at: number, magic: string): void {
    this.bytes.setBytesAt(at, encoder.encode(magic));
  }

  /** Makes the pointer at this place lead to `place`. */
  setPointer(at: number, place: number): void {
    this.#pointers.push({ at, target: { place } });
  }

  /** Makes the pointer at this place lead to a text. */
  setTextPointer(at: number, text: string): void {
    this.#pointers.push({ at, target: this.#textTarget(text) });
  }

  /**
   * Makes the pointer at this place lead to a block that is written later. `write` writes the block, and gives its
   * place.
   */
  setLaterPointer(at: number, write: () => number): void {
    const target: Target = { place: undefined };
    this.#pointers.push({ at, target });
    this.#laterBlocks.push(() => {
      target.place = write();
    });
  }

  /** Writes one pointer for each text, and gives the place of the first one. */
  writeTextPointers(texts: readonly string[]): number {
    const first = this.bytes.reserve(texts.length * POINTER_SIZE);
    texts.forEach((text, index) => this.setTextPointer(first + index * POINTER_SIZE, text));
    return first;
  }

  writeDictionary(names: readonly string[]): number {
    const entries = buildDictionary(names);
    const at = this.startBlock(DICTIONARY.size + entries.length * DICTIONARY_ENTRY.size);
    this.writeMagic(at, DICTIONARY_MAGIC);
    this.bytes.setUint32At(at + DICTIONARY.nameCount, names.length);
    entries.forEach(({ bit, left, right, name }, index) => {
      const entry = at + DICTIONARY.size + index * DICTIONARY_ENTRY.size;
      this.bytes.setInt32At(entry + DICTIONARY_ENTRY.bit, bit);
      this.bytes.setUint16At(entry + DICTIONARY_ENTRY.left, left);
      this.bytes.setUint16At(entry + DICTIONARY_ENTRY.right, right);
      this.setTextPointer(entry + DICTIONARY_ENTRY.name, name);
    });
    return at;
  }

  /** Writes the blocks that were left for later. A block can add others, and the loop writes them too. */
  writeLaterBlocks(): void {
    for (const write of this.#laterBlocks) {
      write();
    }
  }

  /** Writes all the texts, and gives the place of their block. */
  writeTexts(): number {
    const at = this.startBlock(TEXTS.size);
    this.writeMagic(at, TEXTS_MAGIC);
    // The empty text is not counted.
    this.bytes.setUint32At(at + TEXTS.count, this.#texts.size - 1);
    for (const [text, target] of this.#texts) {
      const encoded = encoder.encode(text);
      this.bytes.alignTo(TEXT_ALIGNMENT);
      target.place = this.bytes.size;
      this.bytes.writeUint16(encoded.length);
      this.bytes.writeBytes(encoded);
      this.bytes.writeUint8(0);
    }
    return at;
  }

  /** The place of the letters of a text, once the texts are written. */
  lettersOf(text: string): number {
    return placeOf(this.#textTarget(text)) + TEXT_LENGTH_SIZE;
  }

  /**
   * Writes the values of the pointers, then the list of the ones that lead to something. Gives the place of this list.
   */
  writePointers(): number {
    const dataSize = this.bytes.size;
    this.#pointers.forEach(({ at, target }) => this.bytes.setUint64At(at, placeOf(target)));
    const places = this.#pointers.filter(({ target }) => target.place !== 0).map(({ at }) => at);
    const entries = groupPointers(places.sort((first, second) => first - second));

    const { section, entry } = POINTER_LIST;
    const at = this.startBlock(POINTER_LIST.size + section.size + entries.length * entry.size);
    this.writeMagic(at, POINTER_LIST_MAGIC);
    this.bytes.setUint32At(at + POINTER_LIST.ownPlace, at);
    this.bytes.setUint32At(at + POINTER_LIST.sectionCount, 1);
    const sectionAt = at + POINTER_LIST.size;
    this.bytes.setUint32At(sectionAt + section.dataSize, dataSize);
    this.bytes.setUint32At(sectionAt + section.entryCount, entries.length);
    entries.forEach(({ place, bits }, index) => {
      const entryAt = sectionAt + section.size + index * entry.size;
      this.bytes.setUint32At(entryAt + entry.place, place);
      this.bytes.setUint32At(entryAt + entry.bits, bits);
    });
    return at;
  }

  #textTarget(text: string): Target {
    const known = this.#texts.get(text);
    if (known !== undefined) {
      return known;
    }
    const target: Target = { place: undefined };
    this.#texts.set(text, target);
    return target;
  }
}

function placeOf({ place }: Target): number {
  if (place === undefined) {
    throw new Error("internal error: a block or a text of the EventFlow file was not written.");
  }
  return place;
}

/** Puts together the pointers that are near each other (see `POINTER_LIST`). `places` are in order. */
function groupPointers(places: readonly number[]): { readonly place: number; readonly bits: number }[] {
  const groups: { readonly place: number; bits: number }[] = [];
  for (const place of places) {
    const last = groups.at(-1);
    const distance = last === undefined ? Infinity : (place - last.place) / POINTER_SIZE;
    if (last !== undefined && distance < POINTER_LIST.entry.pointerCount) {
      last.bits |= 1 << distance;
    } else {
      groups.push({ place, bits: 1 });
    }
  }
  return groups;
}
