/** The folder of the app in the profile of the user takes its new name, once. Nothing of the user is lost. */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { moveOldAppFolder, OLD_APP_FOLDER } from "../../editor/viewer/settings/appFolder.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

test("the old folder moves to the new name, with what it holds, even when the new one exists empty", (context) => {
  const appData = temporaryFolder(context);
  mkdirSync(join(appData, OLD_APP_FOLDER));
  writeFileSync(join(appData, OLD_APP_FOLDER, "asset-catalogue.json"), "{}");
  mkdirSync(join(appData, "kongrade-editor"));
  assert.equal(moveOldAppFolder(appData, "kongrade-editor"), true);
  assert.equal(readFileSync(join(appData, "kongrade-editor", "asset-catalogue.json"), "utf8"), "{}");
  assert.equal(existsSync(join(appData, OLD_APP_FOLDER)), false);
  // Once the folder has moved, there is nothing more to do.
  assert.equal(moveOldAppFolder(appData, "kongrade-editor"), false);
});

test("a new folder already filled is kept, and so is the old one; without an old folder nothing happens", (context) => {
  const appData = temporaryFolder(context);
  assert.equal(moveOldAppFolder(appData, "kongrade-editor"), false);
  mkdirSync(join(appData, OLD_APP_FOLDER));
  mkdirSync(join(appData, "kongrade-editor"));
  writeFileSync(join(appData, "kongrade-editor", "asset-catalogue.json"), "new");
  assert.equal(moveOldAppFolder(appData, "kongrade-editor"), false);
  assert.equal(readFileSync(join(appData, "kongrade-editor", "asset-catalogue.json"), "utf8"), "new");
  assert.equal(existsSync(join(appData, OLD_APP_FOLDER)), true);
});
