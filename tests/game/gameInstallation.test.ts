/**
 * Rules for finding the user's game installation, checked with temporary folders (no game files needed).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  findGameInstallFolder,
  findInstallFolderAround,
  openGameInstallation,
} from "../../core/game/gameInstallation.ts";

/** Creates a fake install folder with the two files that identify it, and returns its path. */
function makeFakeInstallFolder(root: string): string {
  const installFolder = join(root, "install folder");
  mkdirSync(join(installFolder, "romfs"), { recursive: true });
  writeFileSync(join(installFolder, "romfs", "index.json"), JSON.stringify({ files: [] }));
  writeFileSync(join(installFolder, "romfs", "romfs.bin"), "");
  return installFolder;
}

function withTemporaryFolder(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "bnz-editor-test-"));
  try {
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("an editor placed in its own folder inside the install folder finds the installation", () => {
  withTemporaryFolder((root) => {
    const installFolder = makeFakeInstallFolder(root);
    const editorFolder = join(installFolder, "kongrade-editor", "resources");
    mkdirSync(editorFolder, { recursive: true });
    assert.equal(findInstallFolderAround(editorFolder), installFolder);
  });
});

test("a folder far from any installation finds nothing", () => {
  withTemporaryFolder((root) => {
    const lonelyFolder = join(root, "a", "b", "c", "d");
    mkdirSync(lonelyFolder, { recursive: true });
    assert.equal(findInstallFolderAround(lonelyFolder), null);
  });
});

test("the environment variable comes before the folders around the program", () => {
  withTemporaryFolder((root) => {
    const installFolder = makeFakeInstallFolder(root);
    const found = findGameInstallFolder(installFolder, { BNZ_RECOMP_INSTALL: "D:\\Elsewhere" });
    assert.equal(found, "D:\\Elsewhere");
  });
});

test("the local settings file comes before the folders around the program", () => {
  withTemporaryFolder((root) => {
    const projectRoot = makeFakeInstallFolder(root);
    writeFileSync(join(projectRoot, "local-settings.json"), JSON.stringify({ recompInstallFolder: "E:\\Game" }));
    assert.equal(findGameInstallFolder(projectRoot, {}), "E:\\Game");
  });
});

test("a broken local settings file gives a clear message", () => {
  withTemporaryFolder((root) => {
    writeFileSync(join(root, "local-settings.json"), JSON.stringify({ recompInstallFolder: 42 }));
    assert.throws(() => findGameInstallFolder(root, {}), /must be a non-empty text value/);
  });
});

test("a local settings file that is not valid JSON explains the usual mistake", () => {
  withTemporaryFolder((root) => {
    // A Windows path with single backslashes is the mistake that really happened while setting up the project.
    writeFileSync(join(root, "local-settings.json"), '{ "recompInstallFolder": "C:\\Games\\install folder" }');
    assert.throws(() => findGameInstallFolder(root, {}), /is not valid JSON.*must be written/);
  });
});

test("opening a folder that is not an installation says which file is missing", () => {
  withTemporaryFolder((root) => {
    const result = openGameInstallation(root);
    assert.ok("problem" in result);
    assert.match(result.problem, /romfs\/index\.json/);
  });
});

test("an installation knows where its mods folder is", () => {
  withTemporaryFolder((root) => {
    const installFolder = makeFakeInstallFolder(root);
    const result = openGameInstallation(installFolder);
    assert.ok(!("problem" in result));
    assert.equal(result.modsFolder, join(installFolder, "mods"));
  });
});
