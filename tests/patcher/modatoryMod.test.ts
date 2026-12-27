/**
 * Checks which mandatory mod the patcher uses, and the one that it comes with.
 */

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readModatoryMod } from "../../patcher/library/modatoryMod.ts";
import { ModLibrary } from "../../patcher/library/modLibrary.ts";
import { examplePackage } from "../support/examplePackage.ts";
import { addModatory } from "../support/patcherLibrary.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

test("the mandatory mod of the patcher opens its tunnel in the three scenarios of the map", () => {
  const modatory = readModatoryMod([fileURLToPath(new URL("../../patcher/modatory", import.meta.url))]);
  assert.ok(modatory !== null);
  assert.notEqual(modatory.patch.tunnels.exit, null);
  // The first scenario is the first visit. So nobody has to finish the game to play a mod.
  assert.deepEqual(modatory.patch.scenarios, [1, 2, 3]);
});

test("a mandatory mod in the folder of the user takes the place of the one of the patcher", (context) => {
  const folder = temporaryFolder(context);
  const shipped = join(folder, "shipped");
  mkdirSync(shipped);
  writeFileSync(join(shipped, "exit.bnzmap"), examplePackage({ name: "Shipped exit", risky: true }));
  const library = new ModLibrary(join(folder, "profile"), shipped);
  assert.equal(library.readModatory()?.patch.name, "Shipped exit");
  addModatory(library, { name: "My exit" });
  assert.equal(library.readModatory()?.patch.name, "My exit");
});

test("the folder of the user is only made once", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  assert.deepEqual([library.makeModatoryFolder(), library.makeModatoryFolder()], [true, false]);
  assert.equal(library.readModatory(), null);
});

test("a mandatory mod must be risky, because it changes a map of the game", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  addModatory(library, { risky: false });
  assert.throws(() => library.readModatory(), /The modatory mod "exit\.bnzmap" is not risky/);
});
