/**
 * The EventFlow reader and writer (core/formats/bfevfl.ts) on all the game's EventFlow files.
 *
 * Every file is either a dialogue or a cut scene (timelines), which is refused with a clear message. Every dialogue,
 * written again, reads back the same; its entry point dictionary is the game's, entry for entry; every pointer of its
 * relocation table points inside the file. Without a game installation, these tests are skipped and say why.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readBfevfl, readRelocatedPointerOffsets, writeBfevfl } from "../../core/formats/bfevfl.ts";
import { DICTIONARY_ENTRIES_OFFSET, DICTIONARY_ENTRY_SIZE } from "../../core/formats/bfevflDictionary.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();

/** The header field that points to the flowchart list, and the flowchart field of its entry point dictionary. */
const FLOWCHART_LIST_FIELD = 0x28;
const ENTRY_POINT_DICTIONARY_FIELD = 0x38;

/** The bit and branches of each entry of the entry point dictionary of a file, as stored. */
function entryPointDictionary(bytes: Uint8Array): { bit: number; left: number; right: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pointer = (at: number): number => Number(view.getBigUint64(at, true));
  const dictionary = pointer(pointer(pointer(FLOWCHART_LIST_FIELD)) + ENTRY_POINT_DICTIONARY_FIELD);
  return Array.from({ length: view.getUint32(dictionary + 4, true) + 1 }, (_, index) => {
    const at = dictionary + DICTIONARY_ENTRIES_OFFSET + index * DICTIONARY_ENTRY_SIZE;
    return { bit: view.getInt32(at, true), left: view.getUint16(at + 4, true), right: view.getUint16(at + 6, true) };
  });
}

if ("skipReason" in configured) {
  test("the game's EventFlow files", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;
  const paths = romfs.listPaths().filter((path) => path.startsWith("Event/EventFlow/") && path.endsWith(".bfevfl.zs"));

  test("every EventFlow file of the game is a dialogue that reads back the same once written, or a refused cut scene", () => {
    let dialogues = 0;
    for (const path of paths) {
      const stored = romfs.readFile(path);
      let chart;
      try {
        chart = readBfevfl(stored);
      } catch (error) {
        assert.match(String(error), /cut scene/, path);
        continue;
      }
      const written = writeBfevfl(chart);
      assert.deepEqual(readBfevfl(written), chart, `${path}: the flowchart must not change`);
      assert.deepEqual(entryPointDictionary(written), entryPointDictionary(stored), `${path}: the game's dictionary`);
      const view = new DataView(written.buffer, written.byteOffset, written.byteLength);
      for (const offset of readRelocatedPointerOffsets(written)) {
        const target = Number(view.getBigUint64(offset, true));
        assert.ok(target > 0 && target < written.length, `${path}: pointer at 0x${offset.toString(16)}`);
      }
      dialogues++;
    }
    assert.ok(dialogues > 0, "the game has dialogues");
  });
}
