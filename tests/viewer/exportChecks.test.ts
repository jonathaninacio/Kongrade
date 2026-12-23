/**
 * The checks before export (editor/viewer/exportChecks.ts): a file of the package that is one of the game's (as stored
 * or decompressed) is a warning; two operations of the same seed an error; a large package and another game version
 * warnings. And a Zstandard frame's content size read from its header (core/formats/zstdFrameSize.ts).
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { compressZstd } from "../../core/formats/zstd.ts";
import { zstdFrameContentSize } from "../../core/formats/zstdFrameSize.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { GameFileOfSize } from "../../core/game/RomfsReader.ts";
import { BIG_PACKAGE_BYTES, erasedBlocks, exportChecks, identicalGameFiles, repeatedSeeds, type GameFilesBySize } from "../../editor/viewer/exportChecks.ts";
import { safeBallSize, writesHoldNoCell } from "../../core/voxel/erasedBlock.ts";
import { writeStl } from "../../core/formats/stl.ts";
import type { Solid } from "../../core/voxel/solids.ts";

/** A game of a few files (stored as given; ".zs" ones compressed), indexed by size as RomfsReader does. */
function fakeGame(files: Record<string, Uint8Array>): GameFilesBySize & { reads: string[] } {
  const stored = new Map(Object.entries(files).map(([path, bytes]) => [path, path.endsWith(".zs") ? compressZstd(bytes) : bytes] as const));
  const reads: string[] = [];
  return {
    reads,
    sizeIndex() {
      const sizes = new Map<number, GameFileOfSize[]>();
      for (const [path, bytes] of stored) {
        sizes.set(bytes.length, [...(sizes.get(bytes.length) ?? []), { path, content: false }]);
        const content = path.endsWith(".zs") ? zstdFrameContentSize(bytes) : null;
        if (content !== null) {
          sizes.set(content, [...(sizes.get(content) ?? []), { path, content: true }]);
        }
      }
      return sizes;
    },
    readStoredFile(path) {
      reads.push(path);
      return stored.get(path)!;
    },
    readFile(path) {
      reads.push(path);
      const bytes = stored.get(path)!;
      return path.endsWith(".zs") ? decompressZstd(bytes) : bytes;
    },
  };
}

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

function patchText(operations: object[], gameVersion = "3.2.0"): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion,
    tool: "Kongrade Editor",
    name: "Checks",
    author: "Me",
    idNamespace: "test/checks",
    map: "RaceLevelStage",
    scenario: 1,
    layerCount: 1,
    operations,
  });
}

const COPY = (seed: string): object => ({
  operation: "copyObject",
  fromMap: "RaceLevelStage",
  fromList: "ObjectList",
  objectId: "a",
  toMap: "RaceLevelStage",
  scenarios: [1],
  toList: "ObjectList",
  idSeed: seed,
});

test("a Zstandard frame says its content's size in its header", () => {
  for (const size of [0, 1, 255, 256, 300, 70000]) {
    assert.equal(zstdFrameContentSize(compressZstd(new Uint8Array(size).fill(7))), size);
  }
  assert.equal(zstdFrameContentSize(bytes("not a frame at all")), null);
});

test("a file of the package that is the game's own, as stored or decompressed, is found; the others are not read", () => {
  const game = fakeGame({ "Model/Rock.bfres.zs": bytes("rock model bytes, quite long to compress well well well"), "Ui/Logo.png": bytes("PNG logo") });
  const found = identicalGameFiles(
    new Map([
      ["assets/rock.bfres", bytes("rock model bytes, quite long to compress well well well")],
      ["preview.png", bytes("PNG logo")],
      ["assets/mine.stl", bytes("my own model, of a length no game file has")],
    ]),
    game,
  );
  assert.deepEqual(found, [
    { file: "assets/rock.bfres", gamePath: "Model/Rock.bfres.zs" },
    { file: "preview.png", gamePath: "Ui/Logo.png" },
  ]);
  assert.ok(!game.reads.includes("assets/mine.stl"));
  // Same size, other bytes: not the game's.
  assert.deepEqual(identicalGameFiles(new Map([["preview.png", bytes("PNG logx")]]), game), []);
});

test("two operations of the same seed are an error; the rest are warnings; a clean mod has none", () => {
  assert.deepEqual(repeatedSeeds(patchText([COPY("rock"), COPY("rock"), COPY("door")])), [{ seed: "rock", count: 2 }]);
  const game = fakeGame({ "Ui/Logo.png": bytes("PNG logo") });
  const checks = exportChecks({ patchText: patchText([COPY("rock"), COPY("rock")], "3.1.0"), assets: new Map(), preview: bytes("PNG logo") }, BIG_PACKAGE_BYTES + 1, game, "3.2.0");
  assert.deepEqual(
    checks.map((check) => [check.kind, check.level]),
    [
      ["repeatedSeed", "error"],
      ["gameFile", "warning"],
      ["bigPackage", "warning"],
      ["otherGameVersion", "warning"],
    ],
  );
  assert.deepEqual(exportChecks({ patchText: patchText([COPY("rock")]), assets: new Map() }, 1000, game, "3.2.0"), []);
  // Without the game's files (no install folder), the files are not compared; the version unknown, not compared either.
  assert.deepEqual(exportChecks({ patchText: patchText([COPY("rock")], "3.1.0"), assets: new Map(), preview: bytes("PNG logo") }, 1000, null, null), []);
});

test("a Write block that the Erase blocks take away whole is a warning; one they only cut is not", () => {
  const point = (value: number): object => ({ X: value, Y: value, Z: value });
  const solid = (effect: string, size: number, center = 5): object => ({ form: "sphere", effect, center: point(center), size: point(size), rotation: point(0), material: "Rock_Type_00" });
  const block = (id: string, name: string, cuts: object[]): object => ({
    operation: "addVoxelPiece",
    map: "RaceLevelStage",
    scenarios: "all",
    name: `Bnz${id}`,
    partsType: "MapObj50cm",
    position: point(0),
    idSeed: `${id}/solid`,
    comment: `MOD: ${name}, a Write block cut by ${cuts.length} block(s)`,
    solids: { solids: [solid("write", 5), ...cuts], rotation: point(0), scale: point(1), cellSize: 0.5, rainfalls: [] },
  });
  const text = patchText([
    block("p1", "Pearl", [solid("erase", 14)]),
    block("p2", "Hollow", [solid("erase", 3)]),
    block("p3", "Whole", []),
    // Two cuts, neither enough alone, but both together; then a skin thinner than the quick look sees.
    block("p4", "Halves", [solid("erase", 7, 4), solid("erase", 7, 6)]),
    block("p5", "Skin", [solid("erase", 4)]),
    block("p6", "Other material", [{ ...solid("dig", 14), material: "Sand_Type_00" }]),
  ]);
  assert.deepEqual(erasedBlocks({ patchText: text, assets: new Map() }), [{ id: "p1", label: "Pearl" }, { id: "p4", label: "Halves" }]);
  const checks = exportChecks({ patchText: text, assets: new Map() }, 1000, null, null);
  assert.deepEqual(checks[0], { kind: "erasedBlock", level: "warning", id: "p1", label: "Pearl" });
  assert.equal(checks.length, 2);
});

test("a Write block too small for its cells is a warning of its own, also with an Erase block near it", () => {
  const point = (value: number): object => ({ X: value, Y: value, Z: value });
  const sphere = (effect: string, size: number, center: number): object => ({ form: "sphere", effect, center: point(center), size: point(size), rotation: point(0), material: "Rock_Type_00" });
  const block = (id: string, name: string, solids: object[], cellSize = 0.5, partsType = "MapObj50cm"): object => ({
    operation: "addVoxelPiece",
    map: "RaceLevelStage",
    scenarios: "all",
    name: `Bnz${id}`,
    partsType,
    position: point(0),
    idSeed: `${id}/solid`,
    comment: `MOD: ${name}, a Write block${solids.length === 1 ? "" : ` cut by ${solids.length - 1} block(s)`}`,
    solids: { solids, rotation: point(0), scale: point(1), cellSize, rainfalls: [] },
  });
  const text = patchText([
    // As Export places a block: the piece's origin 1 cm under its box's lowest corner. A ball of 0.55 m holds no cell
    // of 0.5 m there (the snowmen's eyes); the same ball on a cell's centre holds it.
    block("eye", "Eye", [sphere("write", 0.55, 0.285)]),
    block("centred", "Centred eye", [sphere("write", 0.55, 0.5)]),
    // Too small, and an Erase block over it: the size is what to fix first.
    block("button", "Button", [sphere("write", 0.55, 0.285), sphere("erase", 3, 0.285)]),
    // As wide as the safe size, at the worst place (the middle between eight centres).
    block("ball", "Ball", [sphere("write", 0.9, 0.25)]),
    // Erased whole, not too small: still the other warning.
    block("pearl", "Pearl", [sphere("write", 5, 5), sphere("erase", 14, 5)]),
    // Cells of 1 m: smaller cells are possible.
    block("pebble", "Pebble", [sphere("write", 1, 0.51)], 1, "MapObjDefault"),
  ]);
  const checks = exportChecks({ patchText: text, assets: new Map() }, 1000, null, null);
  assert.deepEqual(checks, [
    { kind: "tooSmallBlock", level: "warning", id: "eye", label: "Eye", cellSize: 0.5, safeSize: 0.9, smallestCells: true },
    { kind: "tooSmallBlock", level: "warning", id: "button", label: "Button", cellSize: 0.5, safeSize: 0.9, smallestCells: true },
    { kind: "erasedBlock", level: "warning", id: "pearl", label: "Pearl" },
    { kind: "tooSmallBlock", level: "warning", id: "pebble", label: "Pebble", cellSize: 1, safeSize: 1.8, smallestCells: false },
  ]);
  assert.deepEqual(erasedBlocks({ patchText: text, assets: new Map() }), [{ id: "pearl", label: "Pearl" }]);
});

test("a Write model too small for its cells is a warning too; a broad one is taken as holding cells", () => {
  // A closed cube of 1 m, centred on its origin, its faces turned outwards.
  const corner = (index: number): number[] => [index & 1 ? 0.5 : -0.5, index & 2 ? 0.5 : -0.5, index & 4 ? 0.5 : -0.5];
  const faces = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const cube = new Float32Array(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap((index) => corner(index ?? 0))));
  const point = (value: number): object => ({ X: value, Y: value, Z: value });
  const block = (id: string, size: number): object => ({
    operation: "addVoxelPiece",
    map: "RaceLevelStage",
    scenarios: "all",
    name: `Bnz${id}`,
    partsType: "MapObj50cm",
    position: point(0),
    idSeed: `${id}/solid`,
    comment: `MOD: ${id}, a Write block`,
    solids: {
      solids: [{ form: "model", effect: "write", center: point(size / 2 + 0.01), size: point(size), rotation: point(0), material: "Rock_Type_00", model: [{ file: "cube.stl", material: "Rock_Type_00" }] }],
      rotation: point(0),
      scale: point(1),
      cellSize: 0.5,
      rainfalls: [],
    },
  });
  const assets = new Map([["cube.stl", writeStl(cube)]]);
  const checks = exportChecks({ patchText: patchText([block("Dice", 0.4), block("Crate", 3)]), assets }, 1000, null, null);
  assert.deepEqual(checks, [{ kind: "tooSmallBlock", level: "warning", id: "Dice", label: "Dice", cellSize: 0.5, safeSize: 0.9, smallestCells: true }]);
});

test("the safe ball size is √3 × the cell and a little, rounded up to 10 cm", () => {
  assert.deepEqual([0.5, 0.8, 1, 1.2, 1.5].map(safeBallSize), [0.9, 1.4, 1.8, 2.1, 2.7]);
  // Wherever such a ball stands, it holds a cell; a ball a little smaller than √3 × cell may not.
  for (const cellSize of [0.5, 0.8, 1, 1.2, 1.5]) {
    for (const offset of [0, 0.13, 0.25, 0.37, 0.5]) {
      const center = [cellSize * (3 + offset), cellSize * (3 + offset / 2), cellSize * (3 + offset)] as const;
      const ball = (size: number): Solid => ({ form: "sphere", effect: "write", center, size: [size, size, size], rotation: [0, 0, 0], material: "Rock_Type_00" });
      assert.equal(writesHoldNoCell([ball(safeBallSize(cellSize))], cellSize), false, `${cellSize} m, offset ${offset}`);
    }
    const middle = [cellSize * 3.5, cellSize * 3.5, cellSize * 3.5] as const;
    const small = Math.sqrt(3) * cellSize * 0.98;
    assert.equal(writesHoldNoCell([{ form: "sphere", effect: "write", center: middle, size: [small, small, small], rotation: [0, 0, 0], material: "Rock_Type_00" }], cellSize), true);
  }
});
