/** How the game of the user is found. The folders are made for the test, so no file of the game is needed. */

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { findGameInstallFolder, findInstallFolderAround, openGameInstallation } from "../../core/game/gameInstallation.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

/** Makes a false install folder, with the two files that say what it is. */
function makeFakeInstallFolder(root: string): string {
  const installFolder = join(root, "install folder");
  mkdirSync(join(installFolder, "romfs"), { recursive: true });
  writeFileSync(join(installFolder, "romfs", "index.json"), JSON.stringify({ files: [] }));
  writeFileSync(join(installFolder, "romfs", "romfs.bin"), "");
  return installFolder;
}

test("an editor placed in its own folder inside the install folder finds the installation", (context) => {
  const root = temporaryFolder(context);
  const installFolder = makeFakeInstallFolder(root);
  const editorFolder = join(installFolder, "kongrade-editor", "resources");
  mkdirSync(editorFolder, { recursive: true });
  assert.equal(findInstallFolderAround(editorFolder), installFolder);
});

test("a folder far from any installation finds nothing", (context) => {
  const root = temporaryFolder(context);
  const lonelyFolder = join(root, "a", "b", "c", "d");
  mkdirSync(lonelyFolder, { recursive: true });
  assert.equal(findInstallFolderAround(lonelyFolder), null);
});

test("the environment variable comes before the folders around the program", (context) => {
  const root = temporaryFolder(context);
  const installFolder = makeFakeInstallFolder(root);
  const found = findGameInstallFolder(installFolder, { BNZ_RECOMP_INSTALL: "D:\\Elsewhere" });
  assert.equal(found, "D:\\Elsewhere");
});

test("the local settings file comes before the folders around the program", (context) => {
  const root = temporaryFolder(context);
  const projectRoot = makeFakeInstallFolder(root);
  writeFileSync(join(projectRoot, "local-settings.json"), JSON.stringify({ recompInstallFolder: "E:\\Game" }));
  assert.equal(findGameInstallFolder(projectRoot, {}), "E:\\Game");
});

test("a broken local settings file gives a clear message", (context) => {
  const root = temporaryFolder(context);
  writeFileSync(join(root, "local-settings.json"), JSON.stringify({ recompInstallFolder: 42 }));
  assert.throws(() => findGameInstallFolder(root, {}), /must be a non-empty text value/);
});

test("a local settings file that is not valid JSON explains the usual mistake", (context) => {
  const root = temporaryFolder(context);
  // A path of Windows with single backslashes is an easy mistake to make in this file.
  writeFileSync(join(root, "local-settings.json"), '{ "recompInstallFolder": "C:\\Games\\install folder" }');
  assert.throws(() => findGameInstallFolder(root, {}), /is not valid JSON.*must be written/);
});

test("opening a folder that is not an installation says which file is missing", (context) => {
  const root = temporaryFolder(context);
  const result = openGameInstallation(root);
  assert.ok("problem" in result);
  assert.match(result.problem, /romfs\/index\.json/);
});

test("an installation knows where its mods folder is", (context) => {
  const root = temporaryFolder(context);
  const installFolder = makeFakeInstallFolder(root);
  const result = openGameInstallation(installFolder);
  assert.ok(!("problem" in result));
  assert.equal(result.modsFolder, join(installFolder, "mods"));
});
