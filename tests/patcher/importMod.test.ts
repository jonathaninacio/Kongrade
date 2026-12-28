/**
 * Checks what the patcher does with the file that the user imports: it refuses it, adds it, updates the mod of the
 * list, or adds it beside the one of another author.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { namespaceMark } from "../../core/bnzon/namespaceMark.ts";
import { isJsonList, type JsonObject } from "../../core/formats/json.ts";
import { requireJsonObject } from "../../core/formats/readJson.ts";
import { copyNamespace } from "../../patcher/library/modCopy.ts";
import { ModLibrary } from "../../patcher/library/modLibrary.ts";
import type { ImportProposal, ModSummary } from "../../patcher/patcherTypes.ts";
import { EXAMPLE, examplePackage, examplePatch } from "../support/examplePackage.ts";
import { addModatory, cardsOf, importTo } from "../support/patcherLibrary.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const AUTHOR = "Kongrade Editor examples";
const OTHER_AUTHOR = "Someone";
const YOUR_VERSIONS: ModSummary["yours"] = { game: "3.2.0", recomp: "0.5.1+44ba6b1" };

const modA = (changes: JsonObject = {}): Uint8Array => examplePackage({ name: "Mod A", idNamespace: "test/a", version: "1.0", ...changes });
const modB = examplePackage({ name: "Mod B", idNamespace: "test/b" });

function proposalOf(library: ModLibrary, bytes: Uint8Array): ImportProposal {
  return library.proposalOf({ name: "mod.bnzmap", bytes }, { riskyMode: true }, YOUR_VERSIONS);
}

test("a file that is not a mod is refused, and nothing is written", (context) => {
  const folder = temporaryFolder(context);
  const library = new ModLibrary(folder);
  const file = { name: "broken.bnzmap", bytes: new TextEncoder().encode("not a package") };
  assert.throws(() => library.importMod(file, { riskyMode: true }), /^Error: "broken\.bnzmap" is not a mod Kongrade Patcher can read: /);
  assert.ok(!existsSync(join(folder, "patcher-state.json")));
});

test("a mod that changes a map of the game is refused without the risky mode, even if it does not say that it is risky", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  assert.throws(() => importTo(library, modA({ risky: true }), { riskyMode: false }), /"Mod A" is a risky mod: .*Turn on the risky mode/);
  assert.throws(() => importTo(library, modA({ risky: false }), { riskyMode: false }), /"Mod A" is a risky mod/);
  assert.deepEqual(cardsOf(library), []);
});

test("a mod that has the id of the mandatory mod is refused", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  addModatory(library, { idNamespace: "test/exit" });
  assert.throws(() => importTo(library, modA({ idNamespace: "test/exit" })), /says it is the mandatory mod/);
});

test("before the import, the user reads what the mod changes", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  const { kind, inList, summary } = proposalOf(library, modA({ gameVersion: "3.1.0", recompVersion: "0.5.1+abcdef0" }));
  assert.deepEqual([kind, inList], ["new", null]);
  assert.deepEqual([summary.layers, summary.changedMaps], [0, ["RaceLevelStage"]]);
  assert.ok(summary.land > 0);
  // The part after "+" makes no difference for a mod.
  assert.deepEqual([summary.madeFor, summary.yours], [{ game: "3.1.0", recomp: "0.5.1" }, { game: "3.2.0", recomp: "0.5.1" }]);
  assert.deepEqual(cardsOf(library), [], "nothing is imported yet");
});

test("two mods of one author with the same name are both in the list", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, modA());
  const namesake = modA({ idNamespace: "test/namesake" });
  assert.deepEqual([proposalOf(library, namesake).kind, importTo(library, namesake)], ["new", "test/namesake"]);
  assert.deepEqual(cardsOf(library).map(({ name, author }) => [name, author]), [["Mod A", AUTHOR], ["Mod A", AUTHOR]]);
});

test("the user can keep the mod of another author, and add this one under it", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, modA());
  importTo(library, modB);
  assert.equal(proposalOf(library, modA({ version: "2.0" })).kind, "update");
  const other = modA({ author: OTHER_AUTHOR, version: "1.1" });
  const proposal = proposalOf(library, other);
  assert.deepEqual([proposal.kind, proposal.inList], ["otherAuthor", { author: AUTHOR, version: "1.0" }]);
  assert.equal(importTo(library, other, { asCopy: true }), copyNamespace("test/a", OTHER_AUTHOR));
  assert.deepEqual(cardsOf(library).map(({ name, author, version }) => [name, author, version]), [
    ["Mod A", AUTHOR, "1.0"],
    ["Mod A", OTHER_AUTHOR, "1.1"],
    ["Mod B", AUTHOR, null],
  ]);
});

test("the next version of a copy updates the copy, not the mod of the other author", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, modA());
  const id = importTo(library, modA({ author: OTHER_AUTHOR, version: "1.1" }), { asCopy: true });
  const next = modA({ author: OTHER_AUTHOR, version: "1.2" });
  const { kind, inList } = proposalOf(library, next);
  assert.deepEqual([kind, inList], ["update", { author: OTHER_AUTHOR, version: "1.1" }]);
  assert.equal(importTo(library, next), id);
  assert.deepEqual(cardsOf(library).map(({ version }) => version), ["1.0", "1.2"]);
});

test("without a copy, the mod of the other author takes the place", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, modA());
  importTo(library, modB);
  assert.equal(importTo(library, modA({ author: OTHER_AUTHOR })), "test/a");
  assert.deepEqual(cardsOf(library).map(({ author }) => author), [OTHER_AUTHOR, AUTHOR]);
});

test("the pieces of ground of a copy have names of their own", (context) => {
  const library = new ModLibrary(temporaryFolder(context));
  const markedName = `Kg${namespaceMark("test/a")}_p1`;
  const operations = [pieceNamed(markedName), pieceNamed("ByHand")];
  importTo(library, modA({ operations }));
  const id = importTo(library, modA({ operations, author: OTHER_AUTHOR }), { asCopy: true });
  const items = library.installPlan(null, { riskyMode: true });
  const newMark = `Kg${namespaceMark(id)}_`;
  assert.equal(items[1]?.patch.idNamespace, id);
  assert.deepEqual(items.map(({ patch }) => patch.operations.map((operation) => ("name" in operation ? operation.name : null))), [
    [markedName, "ByHand"],
    [`${newMark}p1`, `${newMark}ByHand`],
  ]);
});

/** The piece of ground of the example, with another name. */
function pieceNamed(name: string): JsonObject {
  const { operations } = examplePatch();
  assert.ok(isJsonList(operations));
  const pieces = operations.map((operation) => requireJsonObject(operation, "operation", "an object"));
  return { ...pieces.find(({ operation }) => operation === "addVoxelPiece"), name };
}

test("the picture of a package must be a PNG file", () => {
  assert.throws(() => writeBnzmap(EXAMPLE.patchText, EXAMPLE.assets, new Uint8Array([1, 2, 3])), /must be a PNG/);
});
