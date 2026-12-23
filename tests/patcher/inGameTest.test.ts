import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { endInGameTest, inGameTestBackup, inGameTestRunning, startInGameTest } from "../../patcher/inGameTest.ts";

function withFolder(work: (mods: string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-ingame-"));
  try {
    work(join(folder, "mods"));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const TEST_FILES = new Map([["Stage/Test.byml", new Uint8Array([1, 2, 3])]]);

test("a test in game sets the mods folder aside, writes the mod, then puts the folder back as it was", () => {
  withFolder((mods) => {
    mkdirSync(join(mods, "Mine"), { recursive: true });
    writeFileSync(join(mods, "Mine", "a.txt"), "mine");
    startInGameTest(mods, TEST_FILES);
    assert.ok(inGameTestRunning(mods));
    assert.deepEqual([...readFileSync(join(mods, "Stage", "Test.byml"))], [1, 2, 3]);
    assert.equal(readFileSync(join(inGameTestBackup(mods), "Mine", "a.txt"), "utf-8"), "mine");
    // A second test waits for the first to end.
    assert.throws(() => startInGameTest(mods, TEST_FILES), /already holds/);
    assert.equal(endInGameTest(mods), true);
    assert.ok(!inGameTestRunning(mods));
    assert.deepEqual(readdirSync(mods), ["Mine"]);
    assert.equal(endInGameTest(mods), false, "nothing to put back any more");
  });
});

test("without a mods folder before the test, none is left after it", () => {
  withFolder((mods) => {
    startInGameTest(mods, TEST_FILES);
    assert.ok(existsSync(join(mods, "Stage", "Test.byml")));
    endInGameTest(mods);
    assert.ok(!existsSync(mods) && !existsSync(inGameTestBackup(mods)));
  });
});
