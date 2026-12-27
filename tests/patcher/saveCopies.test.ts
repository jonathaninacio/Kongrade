/**
 * Checks the copies of the saves of the game: when one is made, which ones are kept, and how one is put back.
 */

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { copySaves, KEPT_SAVE_COPIES, listSaveCopies, restoreSaves } from "../../patcher/saves/saveCopies.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

/** The folder of a recomp, with one save. The tests write any text in it. */
class InventedInstall {
  readonly folder: string;
  readonly #saves: string;

  constructor(context: TestContext) {
    this.folder = temporaryFolder(context);
    this.#saves = join(this.folder, "profile", "save", "user", "0");
  }

  save(text: string): void {
    mkdirSync(this.#saves, { recursive: true });
    writeFileSync(join(this.#saves, "progress.sav"), text);
  }

  get saved(): string {
    return readFileSync(join(this.#saves, "progress.sav"), "utf-8");
  }
}

const at = (minute: number): Date => new Date(Date.UTC(2026, 11, 14, 10, minute));

test("the saves are copied when there are some, and when they changed", (context) => {
  const install = new InventedInstall(context);
  assert.equal(copySaves(install.folder, "install", at(0)), null);
  install.save("A");
  assert.deepEqual(copySaves(install.folder, "install", at(1)), { name: "2026-12-14 10-01-00", made: at(1).toISOString(), reason: "install", first: true });
  assert.equal(copySaves(install.folder, "testInGame", at(2)), null);
  assert.equal(listSaveCopies(install.folder).length, 1);
});

test("two copies of the same second have two names", (context) => {
  const install = new InventedInstall(context);
  for (const text of ["A", "B"]) {
    install.save(text);
    copySaves(install.folder, "install", at(0));
  }
  assert.deepEqual(listSaveCopies(install.folder).map(({ name }) => name).sort(), ["2026-12-14 10-00-00", "2026-12-14 10-00-00 (2)"]);
});

/** One copy per minute, of a different save each time. */
function copyOften(install: InventedInstall, times: number): void {
  for (let minute = 0; minute < times; minute++) {
    install.save(`save ${minute}`);
    copySaves(install.folder, "install", at(minute));
  }
}

test("the latest copies are kept, and the very first one", (context) => {
  const install = new InventedInstall(context);
  copyOften(install, 15);
  const copies = listSaveCopies(install.folder);
  assert.deepEqual(copies.map(({ made }) => made), [...Array.from({ length: KEPT_SAVE_COPIES }, (_, index) => at(14 - index)), at(0)].map(
    (date) => date.toISOString(),
  ));
  assert.deepEqual(copies.filter(({ first }) => first).map(({ made }) => made), [at(0).toISOString()]);
});

test("a copy can be put back, and the user can undo it", (context) => {
  const install = new InventedInstall(context);
  install.save("before the mods");
  copySaves(install.folder, "install", at(0));
  install.save("broken by a mod");
  restoreSaves(install.folder, listSaveCopies(install.folder)[0]?.name ?? "", at(5));
  assert.equal(install.saved, "before the mods");
  const [undo] = listSaveCopies(install.folder);
  assert.equal(undo?.reason, "restore");
  restoreSaves(install.folder, undo.name, at(6));
  assert.equal(install.saved, "broken by a mod");
  assert.throws(() => restoreSaves(install.folder, "nothing"), /There is no save copy "nothing"/);
});

test("the oldest copy can be put back, even when a new copy takes its place", (context) => {
  const install = new InventedInstall(context);
  copyOften(install, KEPT_SAVE_COPIES + 1);
  install.save("the last game");
  const oldest = listSaveCopies(install.folder).filter(({ first }) => !first).at(-1);
  restoreSaves(install.folder, oldest?.name ?? "", at(30));
  assert.equal(install.saved, "save 1");
});
