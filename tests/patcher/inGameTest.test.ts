/**
 * Checks that "Test in game" gives the user their own "mods" folder back.
 */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { endInGameTest, inGameTestBackup, inGameTestRunning, startInGameTest } from "../../patcher/install/inGameTest.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const TEST_FILES = new Map([["Stage/Test.byml", new Uint8Array([1, 2, 3])]]);

test("the folder of the user is renamed during the test, and comes back after it", (context) => {
  const mods = join(temporaryFolder(context), "mods");
  mkdirSync(mods);
  writeFileSync(join(mods, "mine.txt"), "a file of the user");
  startInGameTest(mods, TEST_FILES);
  assert.ok(inGameTestRunning(mods));
  assert.deepEqual([...readFileSync(join(mods, "Stage", "Test.byml"))], [1, 2, 3]);
  assert.equal(readFileSync(join(inGameTestBackup(mods), "mine.txt"), "utf-8"), "a file of the user");
  assert.throws(() => startInGameTest(mods, TEST_FILES), /already holds the "mods" folder/);
  assert.equal(endInGameTest(mods), true);
  assert.deepEqual(readdirSync(mods), ["mine.txt"]);
  assert.equal(endInGameTest(mods), false);
});

test("a user without a mods folder has none after the test", (context) => {
  const folder = temporaryFolder(context);
  const mods = join(folder, "mods");
  startInGameTest(mods, TEST_FILES);
  assert.ok(existsSync(join(mods, "Stage", "Test.byml")));
  endInGameTest(mods);
  assert.deepEqual(readdirSync(folder), []);
});

test("the folder of the user comes back at once when the files cannot be written", (context) => {
  const mods = join(temporaryFolder(context), "mods");
  mkdirSync(mods);
  writeFileSync(join(mods, "mine.txt"), "a file of the user");
  assert.throws(() => startInGameTest(mods, new Map([["run.exe", new Uint8Array(1)]])), /cannot be written/);
  assert.equal(inGameTestRunning(mods), false);
  assert.deepEqual(readdirSync(mods), ["mine.txt"]);
});
