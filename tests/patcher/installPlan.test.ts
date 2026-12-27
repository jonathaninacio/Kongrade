/**
 * Checks which mods "Install" applies, and in which order.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ModLibrary } from "../../patcher/library/modLibrary.ts";
import { AS_SUBLAYER, examplePackage } from "../support/examplePackage.ts";
import { addModatory, cardsOf, importTo } from "../support/patcherLibrary.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const PLATEAU = examplePackage({ name: "Plateau", idNamespace: "test/plateau" });
const CAVE = examplePackage({ name: "Cave", idNamespace: "test/cave", ...AS_SUBLAYER });
const GROTTO = examplePackage({ name: "Grotto", idNamespace: "test/grotto", ...AS_SUBLAYER });
/** It changes a map of the game, and has no tunnel OUT. */
const RHINO = examplePackage({ name: "Rhino", idNamespace: "test/rhino", risky: true, exit: undefined, operations: [] });
const RISKY_MODE = { riskyMode: true };

test("the mandatory mod comes first, then the mods in the order of the list", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  addModatory(library);
  importTo(library, PLATEAU);
  importTo(library, CAVE, { riskyMode: false });
  const mods = library.installPlan(library.readModatory(), RISKY_MODE);
  assert.deepEqual(mods.map(({ name }) => name), ["Exit", "Plateau", "Cave"]);
  library.recordInstalled(mods);
  assert.deepEqual(cardsOf(library).map(({ name, status }) => [name, status]), [
    ["Exit", "installed"],
    ["Plateau", "installed"],
    ["Cave", "installed"],
  ]);
});

test("a risky mod that is already in the list is only installed in the risky mode", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, PLATEAU);
  assert.deepEqual(library.installPlan(null, RISKY_MODE).map(({ name }) => name), ["Plateau"]);
  assert.throws(() => library.installPlan(null, { riskyMode: false }), /"Plateau" is a risky mod: .*Turn on the risky mode/);
});

test("a sublayer is refused when the mandatory mod is left out", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, CAVE);
  assert.throws(() => library.installPlan(null, RISKY_MODE), /"Cave" is a sublayer mod: .*Activate the mandatory mod again/);
});

test("a sublayer can come before a mod without a tunnel OUT, and not after it", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  addModatory(library);
  importTo(library, CAVE);
  importTo(library, RHINO);
  assert.deepEqual(library.installPlan(library.readModatory(), RISKY_MODE).map(({ name }) => name), ["Exit", "Cave", "Rhino"]);
  assert.deepEqual(cardsOf(library).filter(({ noStack }) => noStack).map(({ name }) => name), ["Rhino"]);
  importTo(library, GROTTO);
  assert.throws(() => library.installPlan(library.readModatory(), RISKY_MODE), /"Grotto" cannot go under "Rhino", which has no exit tunnel/);
});
