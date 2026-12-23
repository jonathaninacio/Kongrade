/**
 * The app's folder in the user's profile moves from its old name (editor/viewer/appFolder.ts), once, without
 * overwriting a folder the new app already filled.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { moveOldAppFolder, OLD_APP_FOLDER } from "../../editor/viewer/appFolder.ts";

function inTemporaryFolder(run: (appData: string) => void): void {
  const appData = mkdtempSync(join(tmpdir(), "app-folder-test-"));
  try {
    run(appData);
  } finally {
    rmSync(appData, { recursive: true, force: true });
  }
}

test("the old folder moves to the new name, with what it holds, even when the new one exists empty", () => {
  inTemporaryFolder((appData) => {
    mkdirSync(join(appData, OLD_APP_FOLDER));
    writeFileSync(join(appData, OLD_APP_FOLDER, "asset-catalogue.json"), "{}");
    mkdirSync(join(appData, "kongrade-editor"));
    assert.equal(moveOldAppFolder(appData, "kongrade-editor"), true);
    assert.equal(readFileSync(join(appData, "kongrade-editor", "asset-catalogue.json"), "utf8"), "{}");
    assert.equal(existsSync(join(appData, OLD_APP_FOLDER)), false);
    // Once moved, nothing more to do.
    assert.equal(moveOldAppFolder(appData, "kongrade-editor"), false);
  });
});

test("a new folder already filled is kept, and so is the old one; without an old folder nothing happens", () => {
  inTemporaryFolder((appData) => {
    assert.equal(moveOldAppFolder(appData, "kongrade-editor"), false);
    mkdirSync(join(appData, OLD_APP_FOLDER));
    mkdirSync(join(appData, "kongrade-editor"));
    writeFileSync(join(appData, "kongrade-editor", "asset-catalogue.json"), "new");
    assert.equal(moveOldAppFolder(appData, "kongrade-editor"), false);
    assert.equal(readFileSync(join(appData, "kongrade-editor", "asset-catalogue.json"), "utf8"), "new");
    assert.equal(existsSync(join(appData, OLD_APP_FOLDER)), true);
  });
});
