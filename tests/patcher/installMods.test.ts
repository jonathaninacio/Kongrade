/**
 * Checks "Install" on the user's own game, and what the window hears of it.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { Worker } from "node:worker_threads";
import { installMods } from "../../patcher/install/installMods.ts";
import type { InstallWorkerInput, InstallWorkerMessage } from "../../patcher/install/installWorker.ts";
import { MODS_MARK } from "../../patcher/install/modsFolder.ts";
import type { InstallItem } from "../../patcher/library/installPlan.ts";
import { ModLibrary } from "../../patcher/library/modLibrary.ts";
import type { InstallProgress } from "../../patcher/patcherTypes.ts";
import { examplePackage } from "../support/examplePackage.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { importTo } from "../support/patcherLibrary.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

function modsToInstall(context: TestContext): InstallItem[] {
  const library = new ModLibrary(temporaryFolder(context));
  importTo(library, examplePackage({ name: "Plateau", idNamespace: "test/plateau" }));
  return library.installPlan(null, { riskyMode: true });
}

test("an install without any mod is refused", (context) => {
  const modsFolder = join(temporaryFolder(context), "mods");
  const game = { has: () => false, readFile: () => new Uint8Array() };
  assert.throws(() => installMods({ mods: [], game, versions: null, modsFolder }), /There is no mod to install/);
  assert.equal(existsSync(modsFolder), false);
});

testOnGame("the progress of an install goes up to 1, and names each piece of ground", ({ romfs }, context) => {
  const mods = modsToInstall(context);
  const heard: InstallProgress[] = [];
  const modsFolder = join(temporaryFolder(context), "mods");
  installMods({ mods, game: romfs, versions: null, modsFolder }, (progress) => heard.push(progress));
  assert.ok(existsSync(join(modsFolder, MODS_MARK)));

  const fractions = heard.map(({ fraction }) => fraction);
  assert.deepEqual(fractions, fractions.toSorted((a, b) => a - b), "it never goes back");
  assert.equal(fractions.at(-1), 1);
  assert.deepEqual([...new Set(heard.map(({ step }) => step.kind))], ["mod", "compress", "write"]);
  const pieces = heard.flatMap(({ step }) => (step.kind === "mod" ? [step.piece] : []));
  const count = mods[0]?.patch.operations.filter(({ operation }) => operation === "addVoxelPiece").length ?? 0;
  assert.ok(count > 0 && pieces.length > count);
  assert.deepEqual(pieces, [null, ...pieces.slice(1).map((_piece, index) => ({ done: index, count: pieces.length - 1 }))]);
});

testOnGame("the thread that installs the mods says how far it is, then what it did", async ({ installFolder }, context) => {
  const modsFolder = join(temporaryFolder(context), "mods");
  const input: InstallWorkerInput = { installFolder, mods: modsToInstall(context), modsFolder };
  const messages: InstallWorkerMessage[] = [];
  await new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL("../../patcher/install/installWorker.ts", import.meta.url), { workerData: input });
    worker.on("message", (message: InstallWorkerMessage) => messages.push(message));
    worker.on("error", reject);
    worker.on("exit", () => resolve());
  });
  const last = messages.pop();
  assert.ok(last !== undefined && "done" in last, JSON.stringify(last));
  assert.ok(last.done.files > 0);
  assert.equal(last.done.setAside, null);
  assert.ok(messages.length > 0 && messages.every((message) => "progress" in message));
  assert.ok(existsSync(join(modsFolder, MODS_MARK)));
});
