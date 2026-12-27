/**
 * The files of the texts of the game (MSBT). All the files of one language are read, and written again with the same
 * bytes. The labels and the messages come back the same. A message that is added can be found again.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readSarc } from "../../core/formats/sarc.ts";
import { addMsbtMessage, msbtTextUnits } from "../../core/formats/texts/addMsbtMessage.ts";
import { type MsbtFile, readMsbt, writeMsbt } from "../../core/formats/texts/msbtFile.ts";
import { msbtLabels, readLabelLists, withLabelLists } from "../../core/formats/texts/msbtLabels.ts";
import { msbtMessages, withMessages } from "../../core/formats/texts/msbtMessages.ts";
import { testsOnGame } from "../support/gameFiles.ts";

/** The same file, with its labels and its texts written again. */
function rebuildMsbt(file: MsbtFile): MsbtFile {
  return withMessages(withLabelLists(file, readLabelLists(file)), msbtMessages(file));
}

const TEXTS = "Mals/EUfr.Product.300.sarc.zs";
const BANANA_NAMES = "Glossary/LevelMsg/Develop/RaceLevelStage/Bananamond.msbt";

testsOnGame("the text files of the game", ({ romfs }) => {
  const archive = readSarc(romfs.readFile(TEXTS));

  test("every French message file is written back with the same bytes, also with its labels and messages rebuilt", () => {
    let count = 0;
    for (const [name, data] of archive.files) {
      if (!name.endsWith(".msbt")) {
        continue;
      }
      const file = readMsbt(data);
      assert.ok(Buffer.compare(writeMsbt(file), data) === 0, name);
      assert.ok(Buffer.compare(writeMsbt(rebuildMsbt(file)), data) === 0, `${name}: labels and messages rebuilt`);
      assert.equal(msbtMessages(file).length, msbtLabels(file).size, `${name}: one label per message`);
      count++;
    }
    assert.ok(count > 500, `only ${count} message files`);
  });

  test("an added banana name is found again, and the other messages are unchanged", () => {
    const data = archive.files.get(BANANA_NAMES);
    assert.ok(data !== undefined);
    const original = readMsbt(data);
    const model = "caac45b7-7f79-4bd6-acc5-a2ca54551f64_Bananamond";
    const added = readMsbt(writeMsbt(addMsbtMessage(original, "new-banana_Bananamond", "Banane dangereuse", model)));
    const labels = msbtLabels(added);
    const index = labels.get("new-banana_Bananamond");
    assert.ok(index !== undefined);
    assert.equal(String.fromCharCode(...(msbtMessages(added)[index] ?? [])), "Banane dangereuse");
    const before = msbtMessages(original);
    for (const [label, position] of msbtLabels(original)) {
      assert.equal(labels.get(label), position, label);
      assert.deepEqual(msbtMessages(added)[position], before[position], label);
    }
    assert.throws(() => addMsbtMessage(added, "new-banana_Bananamond", "x", model), /already exists/);
  });

  test("an empty line in a conversation becomes the game's page break", () => {
    assert.deepEqual([...msbtTextUnits("ab\n\nc")], [0x61, 0x62, 0x0e, 0, 4, 0, 0x63]);
    const data = archive.files.get("StageMsg/RaceLevelStage/SimpleNpcEvent.msbt");
    assert.ok(data !== undefined);
    const model = "201e8dfd-4718-40a2-a8e6-aa346c6cc595_TalkMessage";
    const added = readMsbt(writeMsbt(addMsbtMessage(readMsbt(data), "two-pages_TalkMessage", "Page 1\n\nPage 2", model)));
    const index = msbtLabels(added).get("two-pages_TalkMessage");
    assert.ok(index !== undefined);
    assert.deepEqual([...(msbtMessages(added)[index] ?? [])], [...msbtTextUnits("Page 1\n\nPage 2")], "the tag survives a write and a read");
  });
});
