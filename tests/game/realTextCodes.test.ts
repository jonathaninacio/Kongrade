/**
 * The codes in the texts of the game. Every code of the 17 languages must be accepted, and a code that the game does
 * not have must be refused.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME_LANGUAGES } from "../../core/bnzon/gameLanguages.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { isGameTextCode, namesGameData } from "../../core/formats/texts/gameTextCodes.ts";
import { readMsbt } from "../../core/formats/texts/msbtFile.ts";
import { msbtMessages, msbtTextCodes } from "../../core/formats/texts/msbtMessages.ts";
import { textParts } from "../../core/formats/texts/textCodes.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { installedOnRace } from "../support/madeFiles.ts";

testsOnGame("the codes of the game's texts", (configured) => {
  const { romfs } = configured;

  test("every code of the game's texts is one a mod may write, in the 17 languages", () => {
    const codes = new Set<string>();
    let readings = 0;
    for (const language of GAME_LANGUAGES) {
      for (const [name, data] of readSarc(romfs.readFile(`Mals/${language}.Product.300.sarc.zs`)).files) {
        if (!name.endsWith(".msbt")) {
          continue;
        }
        const file = readMsbt(data);
        msbtTextCodes(file).forEach((code) => codes.add(code));
        // A code that gives how a word is read (group 0, type 0) never covers more characters than there are
        // after it on its line.
        for (const units of msbtMessages(file)) {
          for (let at = units.indexOf(0x0e); at >= 0; at = units.indexOf(0x0e, at + 1)) {
            const end = at + 4 + (units[at + 3] ?? 0) / 2;
            if (units[at + 1] === 0 && units[at + 2] === 0) {
              readings++;
              const covered = units.subarray(end, end + (units[at + 4] ?? 0) / 2);
              assert.ok(covered.length === (units[at + 4] ?? 0) / 2 && !covered.includes(0x0e) && !covered.includes(0x0a), `${language} ${name}`);
            }
            at = end - 1;
          }
        }
      }
    }
    assert.ok(codes.size > 1000 && readings > 10_000);
    const refused = [...codes].filter((code) => textParts(code).some((part) => !("code" in part) || part.code === null || !isGameTextCode(part.code)));
    assert.deepEqual(refused.map((code) => code.slice(0, 60)), []);
  });

  test("a code that names something is installed only when the game's own texts hold the very same", () => {
    const install = (line: string): void => {
      const npc = {
        operation: "addTalkingNpc",
        map: "RaceLevelStage",
        copyOf: "f80add34-6e6f-41b8-86f3-74fc493447ef",
        idSeed: "npc",
        moveTo: { X: 228, Y: -295, Z: 111 },
        line,
      };
      installedOnRace([npc], romfs);
    };
    // "Num" as the texts of the game write it, then a number that has no name in the game.
    const own = [...msbtTextCodes(readMsbt(firstMessagesWith("[[10.0:0006004e0075006d0001]]")))].find((code) => code === "[[10.0:0006004e0075006d0001]]");
    assert.ok(own !== undefined && namesGameData({ group: 10, type: 0, parameters: [] }));
    assert.doesNotThrow(() => install(`You have ${own}`));
    assert.throws(
      () => install("You have [[10.0:00060048006100630001]]"),
      /the code "\[\[10\.0:00060048006100630001\]\]" of a text is not in the game's texts/,
    );
  });

  /** The first file of the texts in American English that has a code. */
  function firstMessagesWith(code: string): Uint8Array {
    for (const [name, data] of readSarc(romfs.readFile("Mals/USen.Product.300.sarc.zs")).files) {
      if (name.endsWith(".msbt") && msbtTextCodes(readMsbt(data)).has(code)) {
        return data;
      }
    }
    throw new Error(`No text of the game holds ${code}.`);
  }
});
