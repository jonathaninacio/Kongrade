/**
 * Checks the problems that the page "Export" finds in a package before it is exported.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { WrittenCopyObject } from "../../core/bnzon/writtenOperations.ts";
import { compressZstd, decompressZstd } from "../../core/formats/zstd.ts";
import { exportChecks, LARGE_PACKAGE_SIZE } from "../../editor/viewer/checks/exportChecks.ts";
import { type GameFilesBySize, gameFilesInPackage } from "../../editor/viewer/checks/gameFilesInPackage.ts";
import { inventedPatch, samePoint, TEST_MAP } from "../support/inventedPatch.ts";

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

const MODEL = bytesOf("a model of the game, long enough to be compressed, compressed, compressed");
const PICTURE = bytesOf("a picture of the game");

/** A game that has these two files. The model is compressed. `reads` are the files that were read. */
function inventedGame(): GameFilesBySize & { readonly reads: string[] } {
  const stored = compressZstd(MODEL);
  const reads: string[] = [];
  const contentOf = (path: string, compressed: Uint8Array): Uint8Array => {
    reads.push(path);
    return path === "Ui/Logo.png" ? PICTURE : compressed;
  };
  return {
    reads,
    sizeIndex: () =>
      new Map([
        [stored.length, [{ path: "Model/Rock.bfres.zs", content: false }]],
        [MODEL.length, [{ path: "Model/Rock.bfres.zs", content: true }]],
        [PICTURE.length, [{ path: "Ui/Logo.png", content: false }]],
      ]),
    readStoredFile: (path) => contentOf(path, stored),
    readFile: (path) => contentOf(path, decompressZstd(stored)),
  };
}

function copyOf(idSeed: string): WrittenCopyObject {
  return {
    operation: "copyObject",
    fromMap: TEST_MAP,
    fromList: "ObjectList",
    objectId: "a",
    toMap: TEST_MAP,
    scenarios: [1],
    toList: "ObjectList",
    idSeed,
    moveTo: samePoint(0),
  };
}

test("a file of the game is found in a package, compressed or not", () => {
  const files = new Map([
    ["assets/rock.bfres", MODEL],
    ["preview.png", PICTURE],
  ]);
  assert.deepEqual(gameFilesInPackage(files, inventedGame()), [
    { file: "assets/rock.bfres", gamePath: "Model/Rock.bfres.zs" },
    { file: "preview.png", gamePath: "Ui/Logo.png" },
  ]);
});

test("only the files of the game that have the same size are read, and their bytes are compared", () => {
  const game = inventedGame();
  assert.deepEqual(gameFilesInPackage(new Map([["assets/mine.stl", bytesOf("a model of the author")]]), game), []);
  assert.deepEqual(game.reads, ["Ui/Logo.png"]);
  assert.deepEqual(gameFilesInPackage(new Map([["assets/mine.stl", bytesOf("of another size")]]), game), []);
  assert.deepEqual(game.reads, ["Ui/Logo.png"]);
});

test("a repeated seed is an error, and the other problems are warnings", () => {
  const exported = {
    patchText: inventedPatch([copyOf("rock"), copyOf("rock"), copyOf("door")], { gameVersion: "3.1.0" }),
    assets: new Map(),
    preview: PICTURE,
  };
  const checks = exportChecks({ exported, size: LARGE_PACKAGE_SIZE + 1, game: inventedGame(), installedGameVersion: "3.2.0" });
  assert.deepEqual(checks, [
    { kind: "repeatedSeed", level: "error", seed: "rock", count: 2 },
    { kind: "gameFile", level: "warning", file: "preview.png", gamePath: "Ui/Logo.png" },
    { kind: "bigPackage", level: "warning", bytes: LARGE_PACKAGE_SIZE + 1 },
    { kind: "otherGameVersion", level: "warning", made: "3.1.0", installed: "3.2.0" },
  ]);
});

test("a package without problems has no check", () => {
  const exported = { patchText: inventedPatch([copyOf("rock")]), assets: new Map() };
  assert.deepEqual(exportChecks({ exported, size: 1000, game: inventedGame(), installedGameVersion: "3.2.0" }), []);
});

test("without the game, its files and its version are not compared", () => {
  const exported = { patchText: inventedPatch([copyOf("rock")], { gameVersion: "3.1.0" }), assets: new Map(), preview: PICTURE };
  assert.deepEqual(exportChecks({ exported, size: 1000, game: null, installedGameVersion: null }), []);
});
