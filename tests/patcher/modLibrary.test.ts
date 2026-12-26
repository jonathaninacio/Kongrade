/**
 * Kongrade Patcher's mods (patcher/modLibrary.ts): importing a `.bnzmap` keeps a copy in the patcher's folder, a mod
 * imported again is an update at its place, the order of a chain changes only as a whole, the state survives a new
 * start, the modatory mod comes first and must be risky, and the status says what is installed.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { readZip, writeZip } from "../../core/formats/zip.ts";
import { pngOfSize } from "../support/png.ts";
import { namespaceMark } from "../../core/bnzon/namespaceMark.ts";
import { copyNamespace } from "../../patcher/modCopy.ts";
import { ModLibrary, STATE_FILE_NAME, STATE_FORMAT } from "../../patcher/modLibrary.ts";

const example = readBnzmap(readFileSync(fileURLToPath(new URL("../../examples/race-test-plateau.bnzmap", import.meta.url))));

/** The example plateau as another mod: its header changed by `changes`. */
function modPackage(changes: Record<string, unknown>): Uint8Array {
  const json = { ...(JSON.parse(example.patchText) as Record<string, unknown>), ...changes };
  return writeBnzmap(JSON.stringify(json, null, 2), example.assets);
}

const modA = (more: Record<string, unknown> = {}): Uint8Array => modPackage({ name: "Mod A", idNamespace: "test/a", version: "1.0", ...more });
const modB = modPackage({ name: "Mod B", idNamespace: "test/b", description: "Second." });
const modC = modPackage({ name: "Mod C", idNamespace: "test/c" });
const otherMap = modPackage({ name: "Elsewhere", idNamespace: "test/elsewhere", map: "OtherStage", operations: [] });

function withFolder(work: (folder: string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-patcher-"));
  try {
    work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const namesOf = (library: ModLibrary, map = "RaceLevelStage"): string[] =>
  library.chains(null).find((chain) => chain.map === map)?.mods.map((card) => card.name) ?? [];

test("an imported mod is copied into the patcher's folder and shown with its header", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    assert.equal(library.importPackage(modB, "b.bnzmap", true), "test/b");
    assert.equal(readdirSync(library.libraryFolder).length, 1);
    const [chain] = library.chains(null);
    assert.equal(chain?.map, "RaceLevelStage");
    assert.deepEqual(chain?.mods[0], {
      id: "test/b",
      name: "Mod B",
      author: "Kongrade Editor examples",
      version: null,
      description: "Second.",
      map: "RaceLevelStage",
      layerCount: 1,
      risky: true, // it changes a map of the game, though it does not say so
      noStack: false,
      releaseNotes: null,
      mandatory: false,
      status: "notInstalled",
      installedVersion: null,
      preview: null,
    });
  });
});

test("the chains survive a new start, in their order; a mod whose file is gone is dropped", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modA(), "a.bnzmap", true);
    library.importPackage(modB, "b.bnzmap", true);
    library.importPackage(otherMap, "elsewhere.bnzmap", true);
    library.importPackage(modC, "c.bnzmap", true);
    const again = new ModLibrary(folder);
    assert.deepEqual(namesOf(again), ["Mod A", "Mod B", "Mod C"]);
    assert.deepEqual(again.chains(null).map((chain) => chain.map), ["RaceLevelStage", "OtherStage"]);
    const fileOfB = readdirSync(library.libraryFolder).find((name) => name.startsWith("Mod-B-"));
    assert.ok(fileOfB !== undefined);
    rmSync(join(library.libraryFolder, fileOfB));
    assert.deepEqual(namesOf(new ModLibrary(folder)), ["Mod A", "Mod C"]);
  });
});

test("a mod imported again is an update: it replaces the old one at its place", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modA(), "a.bnzmap", true);
    library.importPackage(modB, "b.bnzmap", true);
    library.importPackage(modA({ version: "2.0", name: "Mod A two" }), "a2.bnzmap", true);
    assert.deepEqual(namesOf(library), ["Mod A two", "Mod B"]);
    // The old file is gone: one file per mod.
    assert.equal(readdirSync(library.libraryFolder).length, 2);
  });
});

test("a mod this version cannot read stays in the list, to be removed: it stops the install, not the other mods", () => {
  withFolder((folder) => {
    const first = new ModLibrary(folder);
    first.importPackage(modA(), "a.bnzmap", true);
    first.importPackage(modB, "b.bnzmap", true);
    first.importPackage(modC, "c.bnzmap", true);
    // On the disk, B has an operation of another version of Kongrade, and C is no longer a package.
    const entries = readZip(readFileSync(first.fileOf("test/b")));
    const patch = JSON.parse(new TextDecoder().decode(entries.get("patch.bnzon"))) as Record<string, unknown>;
    const other = { ...patch, operations: [{ operation: "doSomethingElse" }] };
    writeFileSync(first.fileOf("test/b"), writeZip(new Map([...entries, ["patch.bnzon", new TextEncoder().encode(JSON.stringify(other))]])));
    writeFileSync(first.fileOf("test/c"), "not a package");

    const library = new ModLibrary(folder);
    const cards = library.chains(null).flatMap((chain) => chain.mods);
    assert.deepEqual(cards.map((card) => card.name).sort(), ["Mod A", "Mod B", "c"]);
    assert.equal(cards.find((card) => card.id === "test/b")?.description, "Second.", "its header is still shown");
    const problems = library.unreadableMods();
    assert.equal(problems.length, 2);
    assert.match(problems[0] ?? "", /"Mod B" cannot be read by this version.*doSomethingElse/);
    assert.match(problems[1] ?? "", /"c" cannot be read by this version/);
    assert.throws(() => library.installPlan(null), /"Mod B" cannot be read/);
    // The others can still be moved, imported and removed; without the unreadable ones, the install is back.
    library.importPackage(modA({ version: "1.1" }), "a.bnzmap", true);
    library.remove("test/b");
    library.remove("test/c");
    assert.deepEqual(library.unreadableMods(), []);
    assert.deepEqual(library.installPlan(null, true).items.map((item) => `${item.name} ${item.version ?? ""}`), ["Mod A 1.1"]);
  });
});

test("the order of a chain changes only as a whole, and only within its map", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modA(), "a.bnzmap", true);
    library.importPackage(otherMap, "elsewhere.bnzmap", true);
    library.importPackage(modB, "b.bnzmap", true);
    library.importPackage(modC, "c.bnzmap", true);
    library.reorder("RaceLevelStage", ["test/c", "test/a", "test/b"]);
    assert.deepEqual(namesOf(library), ["Mod C", "Mod A", "Mod B"]);
    assert.deepEqual(namesOf(new ModLibrary(folder)), ["Mod C", "Mod A", "Mod B"], "the new order is recorded");
    assert.deepEqual(namesOf(library, "OtherStage"), ["Elsewhere"]);
    for (const wrong of [["test/a", "test/b"], ["test/a", "test/b", "test/b"], ["test/a", "test/b", "test/elsewhere"], ["test/a", "test/b", "test/c", "test/x"]]) {
      assert.throws(() => library.reorder("RaceLevelStage", wrong), /does not name each of them once/);
    }
    assert.deepEqual(namesOf(library), ["Mod C", "Mod A", "Mod B"], "a refused order changes nothing");
  });
});

test("a file that is not a mod, and a risky mod, are refused with a message", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    assert.throws(() => library.importPackage(new TextEncoder().encode("not a zip"), "broken.bnzmap"), /^Error: "broken\.bnzmap" is not a mod Kongrade Patcher can read: /);
    assert.throws(() => library.importPackage(modPackage({ name: "Risky one", idNamespace: "test/risky", risky: true }), "risky.bnzmap"), /"Risky one" is a risky mod/);
    assert.equal(library.chains(null).length, 0);
    assert.ok(!existsSync(library.statePath), "nothing is recorded");
  });
});

test("with the risky mode, a risky mod is imported, and installed only while the mode stays on", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    assert.equal(library.importPackage(modPackage({ name: "Risky one", idNamespace: "test/risky", risky: true }), "risky.bnzmap", true), "test/risky");
    assert.equal(library.chains(null)[0]?.mods[0]?.risky, true);
    assert.equal(library.installPlan(null, true).items.length, 1);
    assert.throws(() => library.installPlan(null), /"Risky one" is a risky mod: .*Turn on the risky mode/);
  });
});

test("the modatory mod shipped with the patcher is used until the profile's hidden folder has one", () => {
  withFolder((folder) => {
    const shipped = join(folder, "shipped");
    mkdirSync(shipped);
    writeFileSync(join(shipped, "exit.bnzmap"), modPackage({ name: "Shipped exit", idNamespace: "kongrade/modatory", risky: true }));
    const library = new ModLibrary(join(folder, "profile"), shipped);
    library.makeModatoryFolder();
    assert.equal(library.readModatory()?.patch.name, "Shipped exit");
    writeFileSync(join(library.modatoryFolder, "mine.bnzmap"), modPackage({ name: "My exit", idNamespace: "me/exit", risky: true }));
    assert.equal(library.readModatory()?.patch.name, "My exit", "the hidden folder wins");
  });
});

test("the patcher ships its modatory mod in its own files", () => {
  const shipped = fileURLToPath(new URL("../../patcher/modatory", import.meta.url));
  const names = readdirSync(shipped).filter((name) => name.endsWith(".bnzmap"));
  assert.ok(names.length > 0, "patcher/modatory holds a .bnzmap");
  const read = readBnzmap(readFileSync(join(shipped, names[0] ?? "")));
  assert.equal(read.patch.risky, true);
  assert.notEqual(read.patch.tunnels?.exit ?? null, null, "it adds the exit tunnel");
  assert.deepEqual(read.patch.scenarios, [1, 2, 3], "from the first visit on: nobody has to finish the game to play a mod");
});

test("the modatory mod comes first of its chain, and must be risky", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    assert.equal(library.makeModatoryFolder(), true);
    assert.equal(library.makeModatoryFolder(), false, "made once");
    assert.equal(library.readModatory(), null);
    library.importPackage(modA(), "a.bnzmap", true);
    writeFileSync(join(library.modatoryFolder, "exit.bnzmap"), modPackage({ name: "Exit tunnel", idNamespace: "kongrade/modatory", risky: true }));
    const modatory = library.readModatory();
    assert.ok(modatory !== null);
    const mods = library.chains(modatory)[0]?.mods ?? [];
    assert.deepEqual(mods.map((card) => [card.name, card.mandatory]), [["Exit tunnel", true], ["Mod A", false]]);
    // Moving the chain names only the movable mods; the modatory one stays first.
    library.reorder("RaceLevelStage", ["test/a"]);
    assert.throws(() => library.reorder("RaceLevelStage", ["kongrade/modatory", "test/a"]), /does not name each of them once/);
    writeFileSync(join(library.modatoryFolder, "exit.bnzmap"), modPackage({ name: "Exit tunnel", idNamespace: "kongrade/modatory" }));
    assert.throws(() => library.readModatory(), /is not risky/);
  });
});

test("the status says whether a mod is installed, or installed in another version", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modA({ version: "2.0", releaseNotes: "Two new caves." }), "a.bnzmap", true);
    library.importPackage(modB, "b.bnzmap", true);
    const state = JSON.parse(readFileSync(library.statePath, "utf-8")) as { format: string; mods: { id: string; sha256: string }[] };
    assert.equal(state.format, STATE_FORMAT);
    const shaOfB = state.mods.find((mod) => mod.id === "test/b")?.sha256;
    // What an install will record: B as it is, A in its version 1.0.
    const installed = { "test/a": { sha256: "0".repeat(64), version: "1.0" }, "test/b": { sha256: shaOfB, version: null } };
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, STATE_FILE_NAME), JSON.stringify({ ...state, installed }));
    const cards = new ModLibrary(folder).chains(null)[0]?.mods ?? [];
    assert.deepEqual(
      cards.map((card) => [card.name, card.status, card.installedVersion]),
      [
        ["Mod A", "update", "1.0"],
        ["Mod B", "installed", null],
      ],
    );
    // An update's card carries what is new in it (the window shows it while it is an update).
    assert.equal(cards[0]?.releaseNotes, "Two new caves.");
    assert.equal(cards[1]?.releaseNotes, null);
  });
});

test("a state file that is not the patcher's stops the library, with its path", () => {
  withFolder((folder) => {
    writeFileSync(join(folder, STATE_FILE_NAME), "{ broken");
    assert.throws(() => new ModLibrary(folder), /state file .* cannot be read/);
    writeFileSync(join(folder, STATE_FILE_NAME), JSON.stringify({ format: "something else" }));
    assert.throws(() => new ModLibrary(folder), /is not a state file of Kongrade Patcher/);
  });
});

test("a mod removed is off its chain, the others keep their order; its file is the caller's, its install record stays", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modA(), "a.bnzmap", true);
    library.importPackage(modB, "b.bnzmap", true);
    library.importPackage(modC, "c.bnzmap", true);
    library.recordInstalled(library.installPlan(null, true).items);
    const file = library.fileOf("test/b");
    library.remove("test/b");
    assert.deepEqual(namesOf(library), ["Mod A", "Mod C"]);
    assert.ok(existsSync(file), "the library leaves the file to the caller (the recycle bin)");
    assert.deepEqual(namesOf(new ModLibrary(folder)), ["Mod A", "Mod C"], "kept after a new start");
    library.importPackage(modB, "b.bnzmap", true);
    assert.equal(library.chains(null)[0]?.mods[2]?.status, "installed", "imported again: still known as installed");
    assert.throws(() => library.remove("test/none"), /No imported mod is "test\/none"/);
  });
});

test("a mod that changes the game without saying it is risky is refused all the same without the risky mode", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    assert.throws(() => library.importPackage(modA({ risky: false }), "a.bnzmap"), /"Mod A" is a risky mod/);
    library.importPackage(modA({ risky: false }), "a.bnzmap", true);
    assert.throws(() => library.installPlan(null), /"Mod A" is a risky mod/);
  });
});

test("a mod's identity is only a text: it is never taken for something else, nor for the mandatory mod", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder, join(folder, "shipped"));
    for (const id of ["__proto__", "constructor", "toString"]) {
      library.importPackage(modA({ idNamespace: id, name: id }), "a.bnzmap", true);
    }
    const cards = (): (string | undefined)[] => library.chains(null)[0]?.mods.map((card) => `${card.id} ${card.status}`) ?? [];
    assert.deepEqual(cards(), ["__proto__ notInstalled", "constructor notInstalled", "toString notInstalled"]);
    library.recordInstalled(library.installPlan(null, true).items);
    assert.deepEqual(cards(), ["__proto__ installed", "constructor installed", "toString installed"]);
    assert.equal(new ModLibrary(folder).chains(null)[0]?.mods[0]?.status, "installed", "after a new start");
    mkdirSync(join(folder, "shipped"));
    writeFileSync(join(folder, "shipped", "exit.bnzmap"), modPackage({ name: "Exit", idNamespace: "kongrade/exit", risky: true }));
    assert.throws(() => library.importPackage(modA({ idNamespace: "kongrade/exit" }), "a.bnzmap", true), /says it is the mandatory mod/);
  });
});

test("a state file changed by hand never leads to a file outside the library", () => {
  withFolder((folder) => {
    const outside = join(folder, "precious.bnzmap");
    writeFileSync(outside, "the user's own file");
    const library = new ModLibrary(folder);
    library.importPackage(modA(), "a.bnzmap", true);
    const statePath = join(folder, STATE_FILE_NAME);
    const state = JSON.parse(readFileSync(statePath, "utf-8")) as { mods: { file: string }[] };
    for (const file of ["../precious.bnzmap", "..\\precious.bnzmap", outside]) {
      writeFileSync(statePath, JSON.stringify({ ...state, mods: state.mods.map((mod) => ({ ...mod, file })) }));
      const again = new ModLibrary(folder);
      assert.deepEqual(again.chains(null), []);
      again.importPackage(modA({ version: "2.0" }), "a.bnzmap", true);
      assert.ok(existsSync(outside), "the file outside is still there");
    }
  });
});

test("a mod's preview (its .bnzmap's preview.png) is shown on its card; a package's preview must be a PNG", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    const png = pngOfSize(275, 154);
    library.importPackage(writeBnzmap(example.patchText, example.assets, png), "p.bnzmap", true);
    assert.equal(library.chains(null)[0]?.mods[0]?.preview, `data:image/png;base64,${Buffer.from(png).toString("base64")}`);
    assert.equal(new ModLibrary(folder).chains(null)[0]?.mods[0]?.preview?.startsWith("data:image/png;base64,"), true, "after a new start");
    assert.throws(() => writeBnzmap(example.patchText, example.assets, new Uint8Array([1, 2, 3])), /must be a PNG/);
  });
});

const mine = { game: "3.2.0", recomp: "0.5.1+44ba6b1" };

test("the proposal says what a mod changes, and changes nothing itself", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    const proposal = library.proposalOf(modA({ gameVersion: "3.1.0", recompVersion: "0.5.1+abcdef0" }), "a.bnzmap", true, mine);
    assert.equal(proposal.kind, "new");
    assert.equal(proposal.inList, null);
    const { layers, changedMaps, land, madeFor, yours } = proposal.summary;
    // The example changes a map of the game: no new layer, and the map is named.
    assert.deepEqual({ layers, changedMaps }, { layers: 0, changedMaps: ["RaceLevelStage"] });
    assert.ok(land >= 1);
    // Another version of the game is told; two builds of one recomp are the same version.
    assert.deepEqual({ madeFor, yours }, { madeFor: { game: "3.1.0", recomp: "0.5.1" }, yours: { game: "3.2.0", recomp: "0.5.1" } });
    assert.deepEqual(library.chains(null), []);
    assert.throws(() => library.proposalOf(modA(), "a.bnzmap", false, mine), /risky/i);
  });
});

test("another author's mod that says it is one of the list: replaced, or added below it as a mod of its own", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modA(), "a.bnzmap", true);
    library.importPackage(modB, "b.bnzmap", true);
    const author = "Someone";
    const other = modA({ author, version: "1.1" });
    assert.deepEqual([library.proposalOf(modA({ version: "2" }), "a.bnzmap", true, mine).kind, library.proposalOf(other, "a.bnzmap", true, mine).kind], ["update", "otherAuthor"]);
    const id = library.importChosen(other, "a.bnzmap", true, true);
    assert.equal(id, copyNamespace("test/a", author));
    const cards = library.chains(null)[0]?.mods.map((card) => [card.name, card.author, card.version]);
    assert.deepEqual(cards, [["Mod A", "Kongrade Editor examples", "1.0"], ["Mod A", author, "1.1"], ["Mod B", "Kongrade Editor examples", null]]);
    // The same author's next version updates the copy, never the other one.
    const next = modA({ author, version: "1.2" });
    const proposal = library.proposalOf(next, "a.bnzmap", true, mine);
    assert.deepEqual([proposal.kind, proposal.inList], ["update", { author, version: "1.1" }]);
    assert.equal(library.importChosen(next, "a.bnzmap", true, false), id);
    assert.deepEqual(library.chains(null)[0]?.mods.map((card) => card.version), ["1.0", "1.2", null]);
    // Without a copy: the other author's takes the place.
    library.remove(id);
    assert.equal(library.importChosen(other, "a.bnzmap", true, false), "test/a");
    assert.deepEqual(library.chains(null)[0]?.mods.map((card) => [card.author, card.version]), [[author, "1.1"], ["Kongrade Editor examples", null]]);
  });
});

test("a copy's voxel pieces have names of their own, wherever the patch says them", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    const json = JSON.parse(example.patchText) as { operations: Record<string, unknown>[] };
    const piece = json.operations.find((operation) => operation["operation"] === "addVoxelPiece");
    assert.ok(piece !== undefined);
    const marked = `Kg${namespaceMark("test/a")}_p1`;
    const operations = [{ ...piece, name: marked }, { ...piece, name: "ByHand" }];
    library.importPackage(modA({ operations }), "a.bnzmap", true);
    const id = library.importChosen(modA({ operations, author: "Someone" }), "a.bnzmap", true, true);
    const plan = library.installPlan(null, true);
    const names = plan.items.map((item) => item.patch.operations.map((operation) => (operation.operation === "addVoxelPiece" ? operation.name : "")));
    const mark = `Kg${namespaceMark(id)}_`;
    assert.deepEqual(names, [[marked, "ByHand"], [`${mark}p1`, `${mark}ByHand`]]);
    assert.equal(plan.items[1]?.patch.idNamespace, id);
  });
});
