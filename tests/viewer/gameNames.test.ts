/**
 * The names of the bananas and of the checkpoints of a mod.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { BANANA_NAME, BANANA_NAME_SHAPE, isBananaUnit } from "../../editor/viewer/texts/bananaName.ts";
import { CHECKPOINT_NAME } from "../../editor/viewer/texts/checkpointName.ts";
import { gameNameOwner, newGameName, readGameName, withGameNameImported } from "../../editor/viewer/texts/gameName.ts";
import { readTextsFile } from "../../editor/viewer/texts/textsFile/readTextsFile.ts";
import { textsFileExport } from "../../editor/viewer/texts/textsFile/textsFileExport.ts";
import { asSaved } from "../support/asSaved.ts";
import { filledTextsFile } from "../support/filledTextsFile.ts";

test("the name of a banana starts as the one of the game, and is translated in its own file", () => {
  const name = newGameName(BANANA_NAME, { USen: { Bananamond: "Up the tower" }, EUfr: { Bananamond: "En haut de la tour" } });
  assert.deepEqual(name.texts, { USen: "Up the tower", EUfr: "En haut de la tour" });

  const file = textsFileExport(gameNameOwner(BANANA_NAME, "p2", "Banana", name), "USen");
  assert.ok(file.includes("\n==== BANANA p2 ==== Banana\n"));
  assert.ok(file.includes(`>> EUde · German · at most 1 line of ${BANANA_NAME_SHAPE.length.EUde} characters`));

  const inGerman = filledTextsFile(file, "Bananamond", "EUde", "Oben auf dem Turm");
  const tooLongInItalian = filledTextsFile(inGerman, "Bananamond", "EUit", "x".repeat(BANANA_NAME_SHAPE.length.EUit + 1));
  const { name: after, changed, refused } = withGameNameImported(BANANA_NAME, name, readTextsFile(tooLongInItalian).get("p2"));
  assert.deepEqual([changed, refused], [1, 1]);
  assert.equal(after.texts.EUde, "Oben auf dem Turm");
  assert.deepEqual(readGameName(asSaved(after), "n"), after);
});

test("the name of a checkpoint is found for the two kinds of checkpoints", () => {
  const name = newGameName(CHECKPOINT_NAME, { USen: { CheckPoint: "The Pier" }, EUfr: { CheckPointTmp: "Le quai" } });
  assert.deepEqual(name.texts, { USen: "The Pier", EUfr: "Le quai" });
  const file = textsFileExport(gameNameOwner(CHECKPOINT_NAME, "c1", "CheckPoint", name), "USen");
  assert.ok(file.includes("\n==== CHECKPOINT c1 ==== CheckPoint\n"));
  assert.equal(readTextsFile(file).get("c1")?.get("CheckPoint")?.EUfr, "Le quai");
});

test("only the bananas of the collection have a name", () => {
  for (const unit of ["Bananamond", "BananamondBoss", "BananamondSub", "BananamondSubHang"]) {
    assert.equal(isBananaUnit(unit), true, unit);
  }
  for (const unit of [
    "BananamondDummy",
    "BananamondMainDummy",
    "BananamondChip",
    "BananamondChipRandomPut",
    "Bananamond__AttackableArea",
    "BananamondSubTutorialEmerush",
  ]) {
    assert.equal(isBananaUnit(unit), false, unit);
  }
});
