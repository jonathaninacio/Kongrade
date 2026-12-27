/** Reads the files of an invented game, with and without an add-on content. */

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { parseAddOnIndex } from "../../core/game/fileIndexes.ts";
import { openGameInstallation } from "../../core/game/gameInstallation.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

/** Puts files one after the other, each at a multiple of 16 bytes. Gives all their bytes, and the place of each one. */
function pack(files: readonly (readonly [string, string])[]): { data: Buffer; entries: { path: string; offset: number; size: number }[] } {
  const parts: Buffer[] = [];
  const entries: { path: string; offset: number; size: number }[] = [];
  let offset = 0;
  for (const [path, content] of files) {
    const bytes = Buffer.from(content);
    entries.push({ path, offset, size: bytes.length });
    const padded = Buffer.alloc(Math.ceil(bytes.length / 16) * 16);
    bytes.copy(padded);
    parts.push(padded);
    offset += padded.length;
  }
  return { data: Buffer.concat(parts), entries };
}

/** An "aoc-index.bin" with these entries. A zero ends each name, as in the game. */
function addOnIndex(entries: readonly { path: string; offset: number; size: number }[]): Buffer {
  const names = Buffer.concat(entries.map(({ path }) => Buffer.from(`${path}\0`)));
  const header = Buffer.alloc(0x18 + entries.length * 24);
  header.write("TOTKRFS1", 0, "latin1");
  header.writeBigUInt64LE(BigInt(entries.length), 8);
  header.writeBigUInt64LE(BigInt(header.length), 16);
  let nameAt = 0;
  entries.forEach(({ path, offset, size }, index) => {
    const at = 0x18 + index * 24;
    header.writeBigUInt64LE(BigInt(offset), at);
    header.writeBigUInt64LE(BigInt(size), at + 8);
    header.writeUInt32LE(nameAt, at + 16);
    header.writeUInt32LE(path.length + 1, at + 20);
    nameAt += path.length + 1;
  });
  return Buffer.concat([header, names]);
}

/** A folder of the game with the files of the base game and, when there are some, the files of the add-on content. */
function installFolderWith(context: TestContext, addOn: readonly (readonly [string, string])[] | null): string {
  const installFolder = join(temporaryFolder(context), "install folder");
  mkdirSync(join(installFolder, "romfs"), { recursive: true });
  const base = pack([
    ["StageData/BaseStage.txt", "base map"],
    ["Shared/Both.txt", "from the base game"],
  ]);
  writeFileSync(join(installFolder, "romfs", "romfs.bin"), base.data);
  writeFileSync(join(installFolder, "romfs", "index.json"), JSON.stringify({ files: base.entries }));
  if (addOn !== null) {
    const added = pack(addOn);
    mkdirSync(join(installFolder, "aoc-1"));
    writeFileSync(join(installFolder, "aoc-1", "romfs.bin"), added.data);
    writeFileSync(join(installFolder, "aoc-1", "aoc-index.bin"), addOnIndex(added.entries));
  }
  return installFolder;
}

function readerOf(installFolder: string): RomfsReader {
  const installation = openGameInstallation(installFolder);
  assert.ok(!("problem" in installation));
  return new RomfsReader(installation);
}

test("the add-on content's files are read with the base game's; on the same path, the base game's copy is read", (context) => {
  const installFolder = installFolderWith(context, [
    ["ObjectData/Voxel/AddedPiece.txt", "added ground"],
    ["Shared/Both.txt", "from the add-on"],
  ]);
  const reader = readerOf(installFolder);
  assert.deepEqual(reader.listPaths(), ["ObjectData/Voxel/AddedPiece.txt", "Shared/Both.txt", "StageData/BaseStage.txt"]);
  assert.equal(Buffer.from(reader.readFile("ObjectData/Voxel/AddedPiece.txt")).toString(), "added ground");
  assert.equal(Buffer.from(reader.readFile("StageData/BaseStage.txt")).toString(), "base map");
  assert.equal(Buffer.from(reader.readFile("Shared/Both.txt")).toString(), "from the base game");
  // The sizes come from the two files together.
  assert.ok(reader.sizeIndex().get("added ground".length)?.some((file) => file.path === "ObjectData/Voxel/AddedPiece.txt"));
});

test("without add-on content, only the base game's files are read", (context) => {
  const installFolder = installFolderWith(context, null);
  const installation = openGameInstallation(installFolder);
  assert.ok(!("problem" in installation));
  assert.deepEqual(installation.addOnFolders, []);
  assert.deepEqual(new RomfsReader(installation).listPaths(), ["Shared/Both.txt", "StageData/BaseStage.txt"]);
});

test("an add-on index that is not one, or whose names do not follow its table, is refused with its reason", () => {
  assert.throws(() => parseAddOnIndex(new Uint8Array(32)), /not an add-on content index/);
  const index = addOnIndex([{ path: "A.txt", offset: 0, size: 1 }]);
  index.writeBigUInt64LE(BigInt(index.length - 1), 16);
  assert.throws(() => parseAddOnIndex(index), /names do not start right after their table/);
  assert.deepEqual(parseAddOnIndex(addOnIndex([{ path: "A.txt", offset: 32, size: 5 }])), [{ path: "A.txt", offset: 32, size: 5 }]);
});

test("an add-on file that goes past the end of its packed file is refused", (context) => {
  const installFolder = installFolderWith(context, [["Short.txt", "abc"]]);
  writeFileSync(join(installFolder, "aoc-1", "aoc-index.bin"), addOnIndex([{ path: "Short.txt", offset: 0, size: 999 }]));
  assert.throws(() => readerOf(installFolder), /goes past the end/);
});
