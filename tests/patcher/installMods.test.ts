/**
 * Kongrade Patcher's Install (patcher/installMods.ts, `ModLibrary.installPlan`): the modatory mod first, the imported
 * mods after it in their chain's order, a sublayer mod left out (its placing is not written yet); the "mods" folder of
 * the user set aside (never deleted), one the patcher wrote replaced; what is installed recorded.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { findGameInstallFolder } from "../../core/game/gameInstallation.ts";
import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { ModLibrary } from "../../patcher/modLibrary.ts";
import { installMods, installModsWithProgress, MODS_MARK, writeModsFolder, type InstallWorkerMessage } from "../../patcher/installMods.ts";
import type { InstallProgress } from "../../patcher/patcherTypes.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const example = readBnzmap(readFileSync(fileURLToPath(new URL("../../examples/race-test-plateau.bnzmap", import.meta.url))));

function modPackage(changes: Record<string, unknown>): Uint8Array {
  const json = { ...(JSON.parse(example.patchText) as Record<string, unknown>), ...changes };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) {
      delete json[key];
    }
  }
  return writeBnzmap(JSON.stringify(json, null, 2), example.assets);
}

function withFolder(work: (folder: string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-install-"));
  try {
    work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const SUBLAYER = {
  kind: "sublayer",
  map: undefined,
  scenario: undefined,
  arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
  exit: { position: { X: 0, Y: -40, Z: 0 }, direction: 0, radius: 15 },
  operations: [],
};

test("without the modatory mod (deactivated in the risky mode), a sublayer mod is refused at install", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.importPackage(modPackage({ name: "Cave", idNamespace: "test/cave", ...SUBLAYER }), "cave.bnzmap");
    assert.throws(() => library.installPlan(null), /"Cave" is a sublayer mod: .*Activate the mandatory mod again/);
  });
});

test("nothing is written outside the mods folder, whatever the paths say", () => {
  withFolder((folder) => {
    const mods = join(folder, "game", "mods");
    for (const path of ["../../out.txt", "a/../../../out.txt", "/out.txt", "C:/out.txt", "a\\..\\out.txt", "NUL", "Pack/x.txt."]) {
      assert.throws(() => writeModsFolder(mods, new Map([["Pack/good.txt", new Uint8Array(1)], [path, new Uint8Array(1)]])), /cannot be written in the mods folder/, path);
    }
    // Only the game's data: never a program, nor what the game runs.
    for (const path of ["Pack/run.exe", "dinput8.dll", "Pack/x.bat", "Lua/boot.zs", "Shader/x.zs", "Event/x.bin", "Pack/no-ending"]) {
      assert.throws(() => writeModsFolder(mods, new Map([[path, new Uint8Array(1)]])), /not one of the game's data files/, path);
    }
    assert.equal(existsSync(mods), false, "nothing written at all");
    assert.equal(existsSync(join(folder, "out.txt")), false);
    const good = ["Pack/Actor/a.pack.zs", "Stage/StageParam/a.bgyml", "ClusteredRendering/a.byml", "Voxel/Const/a/vhead.bin", "BananamondInfoList.alsarc.zs"];
    writeModsFolder(mods, new Map(good.map((path) => [path, new Uint8Array(1)])));
    assert.ok(good.every((path) => existsSync(join(mods, ...path.split("/")))));
  });
});

test("the install plan: the modatory mod first, then the list's mods, a sublayer mod in its place", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.makeModatoryFolder();
    writeFileSync(join(library.modatoryFolder, "exit.bnzmap"), modPackage({ name: "Exit", idNamespace: "test/exit", risky: true, operations: [] }));
    library.importPackage(modPackage({ name: "Plateau", idNamespace: "test/plateau" }), "plateau.bnzmap", true);
    library.importPackage(modPackage({ name: "Cave", idNamespace: "test/cave", ...SUBLAYER }), "cave.bnzmap");
    const plan = library.installPlan(library.readModatory(), true);
    assert.deepEqual(plan.items.map((item) => item.name), ["Exit", "Plateau", "Cave"]);
    library.recordInstalled(plan.items);
    const cards = library.chains(library.readModatory())[0]?.mods.map((card) => [card.name, card.status]);
    assert.deepEqual(cards, [
      ["Exit", "installed"],
      ["Plateau", "installed"],
      ["Cave", "installed"],
    ]);
  });
});

test("a risky mod without a tunnel OUT is No stack: a sublayer mod after it is refused at install, one before it is not", () => {
  withFolder((folder) => {
    const library = new ModLibrary(folder);
    library.makeModatoryFolder();
    writeFileSync(join(library.modatoryFolder, "exit.bnzmap"), modPackage({ name: "Exit", idNamespace: "test/exit", risky: true, operations: [] }));
    library.importPackage(modPackage({ name: "Cave", idNamespace: "test/cave", ...SUBLAYER }), "cave.bnzmap");
    library.importPackage(modPackage({ name: "Rhino", idNamespace: "test/rhino", risky: true, exit: undefined, operations: [] }), "rhino.bnzmap", true);
    // Before it: installed.
    assert.deepEqual(library.installPlan(library.readModatory(), true).items.map((item) => item.name), ["Exit", "Cave", "Rhino"]);
    const rhino = library.chains(library.readModatory())[0]?.mods.find((card) => card.name === "Rhino");
    assert.equal(rhino?.noStack, true);
    assert.equal(library.chains(library.readModatory())[0]?.mods.find((card) => card.name === "Cave")?.noStack, false);
    // After it: refused.
    library.importPackage(modPackage({ name: "Grotto", idNamespace: "test/grotto", ...SUBLAYER }), "grotto.bnzmap");
    assert.throws(() => library.installPlan(library.readModatory(), true), /"Grotto" is a sublayer mod, and it comes after "Rhino", a No stack mod/);
  });
});

test("the mods folder: the user's set aside (never deleted), one the patcher wrote replaced, never half written", () => {
  withFolder((folder) => {
    const mods = join(folder, "mods");
    mkdirSync(join(mods, "StageData"), { recursive: true });
    writeFileSync(join(mods, "StageData", "mine.txt"), "the user's");
    const first = new Map([["StageData/RaceLevelStage.alsarc.zs", new Uint8Array([1, 2])]]);
    const setAside = writeModsFolder(mods, first);
    assert.equal(setAside, `${mods} (before Kongrade Patcher)`);
    assert.equal(readFileSync(join(setAside, "StageData", "mine.txt"), "utf-8"), "the user's");
    assert.deepEqual(new Uint8Array(readFileSync(join(mods, "StageData", "RaceLevelStage.alsarc.zs"))), new Uint8Array([1, 2]));
    assert.ok(existsSync(join(mods, MODS_MARK)));
    // Installed again: the patcher's folder is replaced, nothing more set aside.
    assert.equal(writeModsFolder(mods, new Map([["Pack/a.pack.zs", new Uint8Array([3])]])), null);
    assert.equal(existsSync(join(mods, "StageData", "RaceLevelStage.alsarc.zs")), false);
    assert.ok(existsSync(join(mods, "Pack", "a.pack.zs")));
    assert.equal(existsSync(`${mods}.installing`), false);
    // A user's folder again, the first name taken: set aside under a dated name.
    rmSync(join(mods, MODS_MARK));
    const second = writeModsFolder(mods, first, new Date("2026-12-05T03:30:00Z"));
    assert.equal(second, `${mods} (before Kongrade Patcher) 2026-12-05T03-30-00`);
  });
});

// Install step by step (the patcher's progress bar), on the user's own game when it is configured.
const configured = openConfiguredRomfs();
test("installing step by step reports a rising progress up to 1, and writes the same mods folder", { skip: "skipReason" in configured ? configured.skipReason : false }, async () => {
  if ("skipReason" in configured) {
    return;
  }
  const folder = mkdtempSync(join(tmpdir(), "kongrade-progress-"));
  try {
    const library = new ModLibrary(folder);
    library.importPackage(modPackage({ name: "Plateau", idNamespace: "test/plateau" }), "plateau.bnzmap", true);
    const items = library.installPlan(null, true).items;
    const fractions: number[] = [];
    const kinds = new Set<string>();
    const steps: InstallProgress["step"][] = [];
    const outcome = await installModsWithProgress(items, configured.romfs, null, join(folder, "mods"), (progress) => {
      fractions.push(progress.fraction);
      kinds.add(progress.step.kind);
      steps.push(progress.step);
    });
    // The mod's voxel pieces: one step before each, in order, after a first step without a piece.
    const first = steps[0];
    assert.ok(first?.kind === "mod" && first.piece === null, "the first step names the mod, before any piece");
    const pieces = steps.flatMap((step) => (step.kind === "mod" && step.piece !== null ? [step.piece] : []));
    const written = items[0]?.patch.operations.filter((operation) => operation.operation === "addVoxelPiece").length ?? 0;
    assert.ok(written >= 1, "the example builds a voxel piece");
    assert.equal(pieces.length, pieces[0]?.count);
    assert.ok(pieces.length >= written, `pieces: ${pieces.length}`);
    assert.deepEqual(pieces.map((piece) => piece.done), pieces.map((_, index) => index));
    assert.ok(fractions.length >= 3, `steps: ${fractions.length}`);
    assert.ok(fractions.every((fraction, index) => index === 0 || fraction >= (fractions[index - 1] ?? 0)), "the progress never goes back");
    assert.equal(fractions.at(-1), 1);
    assert.deepEqual([...kinds].sort(), ["compress", "mod", "write"]);
    const alone = installMods(items, configured.romfs, null, join(folder, "mods-alone"));
    assert.deepEqual([...outcome.result.files.keys()].sort(), [...alone.result.files.keys()].sort());
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

// The patcher installs in a worker thread (patcher/installWorker.ts): the window never freezes.
const installFolder = findGameInstallFolder(resolve(dirname(fileURLToPath(import.meta.url)), "..", ".."), process.env);
test("the install in a worker thread says how far it is, then its end, and writes the mods folder", { skip: installFolder === null ? "No game installation is configured." : false }, async () => {
  if (installFolder === null) {
    return;
  }
  const folder = mkdtempSync(join(tmpdir(), "kongrade-worker-"));
  try {
    const library = new ModLibrary(folder);
    library.importPackage(modPackage({ name: "Plateau", idNamespace: "test/plateau" }), "plateau.bnzmap", true);
    // The mods go to the worker by copy (structured clone): their patches and assets must survive it.
    const items = library.installPlan(null, true).items;
    // Not "mods" right in the folder: the library keeps its own mods there.
    const modsFolder = join(folder, "install", "mods");
    const messages: InstallWorkerMessage[] = [];
    await new Promise<void>((done, fail) => {
      const worker = new Worker(new URL("../../patcher/installWorker.ts", import.meta.url), { workerData: { installFolder, items, modsFolder } });
      worker.on("message", (message: InstallWorkerMessage) => messages.push(message));
      worker.on("error", fail);
      worker.on("exit", () => done());
    });
    const last = messages.at(-1);
    assert.ok(last !== undefined && "done" in last, `the last message: ${JSON.stringify(last)}`);
    assert.ok(last.done.files > 0);
    assert.equal(last.done.setAside, null);
    const progress = messages.flatMap((message) => ("progress" in message ? [message.progress] : []));
    assert.ok(progress.some((step) => step.step.kind === "mod" && step.step.piece !== null), "a piece is announced");
    assert.equal(progress.at(-1)?.fraction, 1);
    assert.ok(existsSync(join(modsFolder, MODS_MARK)));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
