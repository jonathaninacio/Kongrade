/**
 * Looks into the dialogue files (EventFlow) as the game does, to check the ones that Kongrade writes.
 */

import assert from "node:assert/strict";
import { DICTIONARY, DICTIONARY_ENTRY, FLOWCHART, HEADER, POINTER_LIST, POINTER_SIZE } from "../../core/formats/eventFlow/eventFlowLayout.ts";
import type { DictionaryEntry } from "../../core/formats/eventFlow/nameDictionary.ts";

/** The numbers of a file. */
function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** The place that a pointer of the file leads to. */
function pointerAt(view: DataView, at: number): number {
  return Number(view.getBigUint64(at, true));
}

/** The places of the pointers that the file lists. */
function listedPointers(view: DataView): number[] {
  const { size, sectionCount, section, entry } = POINTER_LIST;
  const list = view.getUint32(HEADER.pointerList, true);
  assert.equal(view.getUint32(list + sectionCount, true), 1);
  const entryCount = view.getUint32(list + size + section.entryCount, true);
  return Array.from({ length: entryCount }, (_, index) => list + size + section.size + index * entry.size).flatMap((at) => {
    const place = view.getUint32(at + entry.place, true);
    const bits = view.getUint32(at + entry.bits, true);
    return Array.from({ length: entry.pointerCount }, (_, bit) => bit)
      .filter((bit) => ((bits >>> bit) & 1) === 1)
      .map((bit) => place + bit * POINTER_SIZE);
  });
}

/**
 * Checks that a file lists its pointers, and that each one leads to a place in the file. `where` names the file in the
 * messages.
 */
export function checkPointers(bytes: Uint8Array, where: string): void {
  const view = viewOf(bytes);
  const pointers = listedPointers(view);
  assert.ok(pointers.length > 0, `${where}: the file lists its pointers`);
  for (const pointer of pointers) {
    const target = pointerAt(view, pointer);
    assert.ok(target > 0 && target < bytes.length, `${where}: the pointer at ${pointer} leads to ${target}`);
  }
}

/** The dictionary of the entry points of a file, without the names. */
export function entryPointDictionary(bytes: Uint8Array): Omit<DictionaryEntry, "name">[] {
  const view = viewOf(bytes);
  const flowchart = pointerAt(view, pointerAt(view, HEADER.flowchartList));
  const dictionary = pointerAt(view, flowchart + FLOWCHART.entryPointDictionary);
  const nameCount = view.getUint32(dictionary + DICTIONARY.nameCount, true);
  return Array.from({ length: nameCount + 1 }, (_, index) => {
    const entry = dictionary + DICTIONARY.size + index * DICTIONARY_ENTRY.size;
    return {
      bit: view.getInt32(entry + DICTIONARY_ENTRY.bit, true),
      left: view.getUint16(entry + DICTIONARY_ENTRY.left, true),
      right: view.getUint16(entry + DICTIONARY_ENTRY.right, true),
    };
  });
}

/** Searches a name in a dictionary, as the game does. Gives the place of its entry, or null. */
export function findInDictionary(entries: readonly DictionaryEntry[], name: string): number | null {
  const bytes = [...new TextEncoder().encode(name)].reverse();
  let parentBit = entries[0]?.bit ?? 0;
  let index = entries[0]?.left ?? 0;
  for (let entry = entries[index]; entry !== undefined && parentBit < entry.bit; entry = entries[index]) {
    parentBit = entry.bit;
    const isOne = (((bytes[entry.bit >> 3] ?? 0) >> (entry.bit & 7)) & 1) === 1;
    index = isOne ? entry.right : entry.left;
  }
  return index !== 0 && entries[index]?.name === name ? index : null;
}
