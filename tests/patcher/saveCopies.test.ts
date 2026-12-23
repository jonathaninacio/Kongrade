import { strict as assert } from "node:assert";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { copySaves, KEPT_SAVE_COPIES, listSaveCopies, restoreSaves } from "../../patcher/saveCopies.ts";

function withInstall(work: (folder: string, save: (text: string) => void, saved: () => string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-saves-"));
  const file = join(folder, "profile", "save", "user", "0", "progress.sav");
  const save = (text: string): void => {
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  };
  try {
    work(folder, save, () => readFileSync(file, "utf-8"));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const at = (minute: number): Date => new Date(Date.UTC(2026, 11, 14, 10, minute));

test("no saves yet: no copy; the same saves twice: one copy", () => {
  withInstall((folder, save) => {
    assert.equal(copySaves(folder, "install", at(0)), null);
    save("A");
    assert.equal(copySaves(folder, "install", at(1))?.first, true);
    assert.equal(copySaves(folder, "testInGame", at(2)), null, "the same as the latest");
    assert.equal(listSaveCopies(folder).length, 1);
  });
});

test("the ten latest copies are kept, and the very first one", () => {
  withInstall((folder, save) => {
    for (let index = 0; index < 15; index++) {
      save(`state ${index}`);
      copySaves(folder, "install", at(index));
    }
    const copies = listSaveCopies(folder);
    assert.equal(copies.length, KEPT_SAVE_COPIES + 1);
    assert.equal(copies.at(-1)?.first, true);
    assert.equal(copies.at(-1)?.made, at(0).toISOString());
    assert.equal(copies[0]?.made, at(14).toISOString());
    assert.equal(copies.filter((copy) => copy.first).length, 1);
  });
});

test("a copy put back gives the saves as they were, and the saves before it are copied (a restore can be undone)", () => {
  withInstall((folder, save, saved) => {
    save("before mods");
    copySaves(folder, "install", at(0));
    save("broken by a mod");
    restoreSaves(folder, listSaveCopies(folder).at(-1)?.name ?? "", at(5));
    assert.equal(saved(), "before mods");
    const undo = listSaveCopies(folder)[0];
    assert.equal(undo?.reason, "restore");
    restoreSaves(folder, undo?.name ?? "", at(6));
    assert.equal(saved(), "broken by a mod");
    assert.throws(() => restoreSaves(folder, "nothing"), /no save copy/);
  });
});
