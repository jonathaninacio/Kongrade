/**
 * The maps of the folder "maps", which come with each release. They are installed in a test on the files of the real
 * game, as Kongrade Patcher does it.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { findGameInstallFolder } from "../../core/game/gameInstallation.ts";
import type { TestInstallResult } from "../../editor/viewer/checks/exportCheckTypes.ts";

const root = join(import.meta.dirname, "..", "..");
const installFolder = findGameInstallFolder(root, process.env);

for (const name of readdirSync(join(root, "maps"))) {
  test(`${name} installs without a warning`, { skip: installFolder === null ? "No game installation is configured." : false }, async () => {
    const result = await new Promise<TestInstallResult>((done, failed) => {
      const worker = new Worker(new URL("../../editor/installTestWorker.ts", import.meta.url), {
        workerData: {
          installFolder,
          modatoryFolder: join(root, "patcher", "modatory"),
          bytes: readFileSync(join(root, "maps", name)),
          fileName: name,
          inGame: false,
        },
      });
      worker.on("message", (message: { result?: TestInstallResult }) => {
        if (message.result !== undefined) {
          done(message.result);
        }
      });
      worker.on("error", failed);
    });
    assert.ok(result.ok, JSON.stringify(result));
    assert.deepEqual(result.warnings, []);
  });
}
