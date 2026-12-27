/**
 * Checks the list of the mods of the patcher: what it shows, its order, and what it remembers.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { JsonObject } from "../../core/formats/json.ts";
import { readZip } from "../../core/formats/zip/readZip.ts";
import { writeZip } from "../../core/formats/zip/writeZip.ts";
import { ModLibrary } from "../../patcher/library/modLibrary.ts";
import { examplePackage, examplePatch } from "../support/examplePackage.ts";
import { addModatory, cardsOf, importTo, namesOf } from "../support/patcherLibrary.ts";
import { pngOfSize } from "../support/png.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const modA = (changes: JsonObject = {}): Uint8Array => examplePackage({ name: "Mod A", idNamespace: "test/a", version: "1.0", ...changes });
const modB = examplePackage({ name: "Mod B", idNamespace: "test/b", description: "Second." });
const modC = examplePackage({ name: "Mod C", idNamespace: "test/c" });
const modElsewhere = examplePackage({ name: "Elsewhere", idNamespace: "test/elsewhere", map: "OtherStage", operations: [] });

function libraryWith(folder: string, ...packages: readonly Uint8Array[]): ModLibrary {
  const library = new ModLibrary(folder);
  packages.forEach((bytes) => importTo(library, bytes));
  return library;
}

test("a card shows what the mod says of itself", (context) => {
  const library = libraryWith(temporaryFolder(context), modB);
  assert.deepEqual(library.chains(null), [
    {
      map: "RaceLevelStage",
      mods: [
        {
          id: "test/b",
          name: "Mod B",
          author: "Kongrade Editor examples",
          version: null,
          description: "Second.",
          map: "RaceLevelStage",
          layerCount: 1,
          // It changes a map of the game, even if it does not say so.
          risky: true,
          noStack: false,
          releaseNotes: null,
          mandatory: false,
          status: "notInstalled",
          installedVersion: null,
          preview: null,
        },
      ],
    },
  ]);
});

test("a card shows the picture of the mod", (context) => {
  const folder = temporaryFolder(context);
  const picture = pngOfSize(275, 154);
  libraryWith(folder, examplePackage({}, picture));
  assert.equal(cardsOf(new ModLibrary(folder))[0]?.preview, `data:image/png;base64,${Buffer.from(picture).toString("base64")}`);
});

test("the patcher keeps its own copy of the mods, and finds them again at the next start", (context) => {
  const folder = temporaryFolder(context);
  const library = libraryWith(folder, modA(), modB, modElsewhere, modC);
  assert.deepEqual(new ModLibrary(folder).chains(null).map(({ map, mods }) => [map, ...mods.map(({ name }) => name)]), [
    ["RaceLevelStage", "Mod A", "Mod B", "Mod C"],
    ["OtherStage", "Elsewhere"],
  ]);
  rmSync(library.fileOf("test/b"));
  assert.deepEqual(namesOf(new ModLibrary(folder)), ["Mod A", "Mod C", "Elsewhere"], "a mod whose file was deleted is no longer in the list");
});

test("another version of a mod takes its place, and its old file is deleted", (context) => {
  const library = libraryWith(temporaryFolder(context), modA(), modB, modA({ version: "2.0", name: "Mod A two" }));
  assert.deepEqual(namesOf(library), ["Mod A two", "Mod B"]);
  assert.equal(readdirSync(dirname(library.fileOf("test/a"))).length, 2);
});

test("the user gives the mods of a map another order", (context) => {
  const folder = temporaryFolder(context);
  const library = libraryWith(folder, modA(), modElsewhere, modB, modC);
  library.reorder("RaceLevelStage", ["test/c", "test/a", "test/b"]);
  assert.deepEqual(namesOf(library), ["Mod C", "Mod A", "Mod B", "Elsewhere"]);
  assert.deepEqual(namesOf(new ModLibrary(folder)), namesOf(library));
});

test("an order that does not have each mod of the map once is refused, and changes nothing", (context) => {
  const library = libraryWith(temporaryFolder(context), modA(), modElsewhere, modB, modC);
  const wrongOrders = [
    ["test/a", "test/b"],
    ["test/a", "test/b", "test/b"],
    ["test/a", "test/b", "test/elsewhere"],
    ["test/a", "test/b", "test/c", "test/x"],
  ];
  for (const order of wrongOrders) {
    assert.throws(() => library.reorder("RaceLevelStage", order), /does not name each of them once/);
  }
  assert.deepEqual(namesOf(library), ["Mod A", "Mod B", "Mod C", "Elsewhere"]);
});

test("the mandatory mod is the first of its map, and it cannot be moved", (context) => {
  const library = libraryWith(temporaryFolder(context), modA());
  addModatory(library);
  assert.deepEqual(cardsOf(library).map(({ name, mandatory }) => [name, mandatory]), [
    ["Exit", true],
    ["Mod A", false],
  ]);
  library.reorder("RaceLevelStage", ["test/a"]);
  assert.throws(() => library.reorder("RaceLevelStage", ["test/exit", "test/a"]), /does not name each of them once/);
});

test("a mod that is removed keeps its file and what the game has of it", (context) => {
  const folder = temporaryFolder(context);
  const library = libraryWith(folder, modA(), modB, modC);
  library.recordInstalled(library.installPlan(null, { riskyMode: true }));
  const file = library.fileOf("test/b");
  library.remove("test/b");
  assert.deepEqual(namesOf(new ModLibrary(folder)), ["Mod A", "Mod C"]);
  assert.ok(existsSync(file), "the main program puts the file in the recycle bin");
  assert.throws(() => library.fileOf("test/b"), /No imported mod is "test\/b"/);
  importTo(library, modB);
  assert.deepEqual(cardsOf(library).map(({ name, status }) => [name, status]).at(-1), ["Mod B", "installed"]);
});

test("a card says whether the game has the mod, and which version", (context) => {
  const library = libraryWith(temporaryFolder(context), modA(), modB);
  library.recordInstalled(library.installPlan(null, { riskyMode: true }));
  importTo(library, modA({ version: "2.0", releaseNotes: "Two new caves." }));
  importTo(library, modC);
  assert.deepEqual(cardsOf(library).map(({ name, status, installedVersion, releaseNotes }) => [name, status, installedVersion, releaseNotes]), [
    ["Mod A", "update", "1.0", "Two new caves."],
    ["Mod B", "installed", null, null],
    ["Mod C", "notInstalled", null, null],
  ]);
});

test("a mod that cannot be read stays in the list, and stops the install until it is removed", (context) => {
  const folder = temporaryFolder(context);
  const first = libraryWith(folder, modA(), modB, modC);
  replacePatch(first.fileOf("test/b"), {
    ...examplePatch(),
    name: "Mod B",
    idNamespace: "test/b",
    description: "Second.",
    operations: [{ operation: "doSomethingElse" }],
  });
  writeFileSync(first.fileOf("test/c"), "not a package");

  const library = new ModLibrary(folder);
  assert.deepEqual(namesOf(library).sort(), ["Mod A", "Mod B", "c"]);
  assert.equal(cardsOf(library).find(({ id }) => id === "test/b")?.description, "Second.", "what comes before the operations is shown");
  const problems = library.unreadableMods();
  assert.equal(problems.length, 2);
  assert.match(problems[0] ?? "", /"Mod B" cannot be read by this version.*doSomethingElse/);
  assert.match(problems[1] ?? "", /"c" cannot be read by this version/);
  assert.throws(() => library.installPlan(null, { riskyMode: true }), /"Mod B" cannot be read/);

  importTo(library, modA({ version: "1.1" }));
  library.remove("test/b");
  library.remove("test/c");
  assert.deepEqual(library.unreadableMods(), []);
  assert.deepEqual(library.installPlan(null, { riskyMode: true }).map(({ name, version }) => [name, version]), [["Mod A", "1.1"]]);
});

/** Writes another patch in a package, without any check. */
function replacePatch(path: string, patch: JsonObject): void {
  const entries = readZip(readFileSync(path));
  writeFileSync(path, writeZip(new Map([...entries, ["patch.bnzon", new TextEncoder().encode(JSON.stringify(patch))]])));
}

test("the id of a mod can be any text, even one that JavaScript uses", (context) => {
  const folder = temporaryFolder(context);
  const ids = ["__proto__", "constructor", "toString"];
  const library = libraryWith(folder, ...ids.map((id) => modA({ idNamespace: id, name: id })));
  assert.deepEqual(cardsOf(library).map(({ id, status }) => [id, status]), ids.map((id) => [id, "notInstalled"]));
  library.recordInstalled(library.installPlan(null, { riskyMode: true }));
  assert.deepEqual(cardsOf(new ModLibrary(folder)).map(({ id, status }) => [id, status]), ids.map((id) => [id, "installed"]));
});

test("a state file changed by hand never leads to a file outside the library", (context) => {
  const folder = temporaryFolder(context);
  libraryWith(folder, modA());
  const statePath = join(folder, "patcher-state.json");
  const state = readFileSync(statePath, "utf-8");
  const outside = join(folder, "precious.bnzmap");
  writeFileSync(outside, "a file of the user");
  for (const file of ["../precious.bnzmap", "..\\precious.bnzmap", outside]) {
    writeFileSync(statePath, state.replace(/"file": "[^"]*"/, () => `"file": ${JSON.stringify(file)}`));
    const library = new ModLibrary(folder);
    assert.deepEqual(namesOf(library), []);
    importTo(library, modA({ version: "2.0" }));
    assert.ok(existsSync(outside));
  }
});

test("a state file that is not the one of the patcher stops the library, and the error has its path", (context) => {
  const folder = temporaryFolder(context);
  const statePath = join(folder, "patcher-state.json");
  writeFileSync(statePath, "{ broken");
  assert.throws(() => new ModLibrary(folder), /state file .*patcher-state\.json" cannot be read/);
  writeFileSync(statePath, JSON.stringify({ format: "something else" }));
  assert.throws(() => new ModLibrary(folder), /patcher-state\.json" is not a state file of Kongrade Patcher/);
});
