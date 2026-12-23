/**
 * The checks before export: what Export says about a .bnzmap before it is written. Plain data,
 * without the window (tests/viewer/exportChecks.test.ts); the main process runs them, as it holds the game's files.
 *
 * - An error keeps the mod from being exported (Kongrade Patcher would refuse it at Install):
 *   - "repeatedSeed": two operations make an object from the same `idSeed`, so with the same Id
 *     (core/bnzon/applyPatch.ts throws "the patch already created an object with the seed …").
 * - A warning lets it be exported:
 *   - "erasedBlock": the Erase and Dig blocks take a Write block away whole (core/voxel/erasedBlock.ts): the patcher leaves
 *     it out, and a script that waits for it to break never goes on;
 *   - "tooSmallBlock": a Write block is too small for its cells, none has its centre inside it (core/voxel/erasedBlock.ts):
 *     the patcher leaves it out as well;
 *   - "goneTargets": a script names elements that are no longer in the mod (editor/viewer/scriptChecks.ts, read from the mod);
 *   - "gameFile": a file of the package is byte for byte one of the game's (as stored, or decompressed): the mod may be
 *     forbidden, the file being under the license of the original game's developers;
 *   - "bigPackage": the package is large (slow to share and to install);
 *   - "otherGameVersion": the mod was made with another version of the game than the one installed (a .bnzmap taken
 *     up again): what it copies may have moved.
 */

import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { emptyPieceReason, hasSmallestCells, safeBallSize, solidsWithMeshes } from "../../core/voxel/erasedBlock.ts";
import type { GameFileOfSize } from "../../core/game/RomfsReader.ts";
import type { ExportPackage } from "./exportPackage.ts";
import type { ExportCheck } from "./exportCheckTypes.ts";

export type { ExportCheck } from "./exportCheckTypes.ts";

/** Above this, a package is said to be large (bytes). */
export const BIG_PACKAGE_BYTES = 50 * 1024 * 1024;

/** The game's files, by size, and their bytes (core/game/RomfsReader.ts `sizeIndex`, `readStoredFile`, `readFile`). */
export interface GameFilesBySize {
  sizeIndex(): ReadonlyMap<number, readonly GameFileOfSize[]>;
  readStoredFile(path: string): Uint8Array;
  readFile(path: string): Uint8Array;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let index = 0; index < a.length; index++) {
    if (a[index] !== b[index]) {
      return false;
    }
  }
  return true;
}

/** The package's files (its name in the .bnzmap → bytes), the patch left out (a text the editor writes). */
function packageFiles(exported: ExportPackage): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>([...exported.assets].map(([path, bytes]) => [`assets/${path}`, bytes]));
  if (exported.preview !== undefined) {
    files.set("preview.png", exported.preview);
  }
  return files;
}

/** The game file each of the package's files is byte for byte, when one is (only the files of the same size are read). */
export function identicalGameFiles(files: ReadonlyMap<string, Uint8Array>, game: GameFilesBySize): { file: string; gamePath: string }[] {
  if (files.size === 0) {
    return [];
  }
  const bySize = game.sizeIndex();
  const found: { file: string; gamePath: string }[] = [];
  for (const [file, bytes] of files) {
    for (const candidate of bySize.get(bytes.length) ?? []) {
      const theirs = candidate.content ? game.readFile(candidate.path) : game.readStoredFile(candidate.path);
      if (sameBytes(bytes, theirs)) {
        found.push({ file, gamePath: candidate.path });
        break;
      }
    }
  }
  return found;
}

/** The seeds that more than one operation makes an object from. */
export function repeatedSeeds(patchText: string): { seed: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const operation of parseBnzon(patchText).operations) {
    const seed = "idSeed" in operation ? operation.idSeed : undefined;
    if (typeof seed === "string") {
      counts.set(seed, (counts.get(seed) ?? 0) + 1);
    }
  }
  return [...counts].filter(([, count]) => count > 1).map(([seed, count]) => ({ seed, count }));
}

/**
 * The Write blocks nothing is left of: the id of the element each comes from, its name, why (too small for its cells, or
 * erased whole) and its cell size.
 */
export function emptyBlocks(exported: Pick<ExportPackage, "patchText" | "assets">): { id: string; label: string; reason: "tooSmall" | "erased"; cellSize: number }[] {
  return parseBnzon(exported.patchText).operations.flatMap((operation) => {
    if (operation.operation !== "addVoxelPiece" || operation.source.kind !== "solids") {
      return [];
    }
    const { solids, cellSize } = operation.source;
    const reason = emptyPieceReason(solidsWithMeshes(solids, exported.assets, operation.name), cellSize);
    if (reason === null) {
      return [];
    }
    // The export's own comment (modExport.ts): "MOD: <name>, a Write block cut by 1 block(s)".
    const label = /^MOD: (.*), a Write block/.exec(operation.comment ?? "")?.[1] ?? operation.name;
    return [{ id: operation.idSeed.replace(/\/solid$/, ""), label, reason, cellSize }];
  });
}

/** The Write blocks that the Erase and Dig blocks take away whole: the id of the element each comes from, and its name. */
export function erasedBlocks(exported: Pick<ExportPackage, "patchText" | "assets">): { id: string; label: string }[] {
  return emptyBlocks(exported).flatMap(({ id, label, reason }) => (reason === "erased" ? [{ id, label }] : []));
}

/** A check of a Write block nothing is left of. */
function emptyBlockCheck({ id, label, reason, cellSize }: ReturnType<typeof emptyBlocks>[number]): ExportCheck {
  return reason === "erased"
    ? { kind: "erasedBlock", level: "warning", id, label }
    : { kind: "tooSmallBlock", level: "warning", id, label, cellSize, safeSize: safeBallSize(cellSize), smallestCells: hasSmallestCells(cellSize) };
}

/**
 * Every check of a package: the errors first. `game` null: the game's files cannot be read (no install folder), its
 * files are not compared; `installedGameVersion` null: unknown.
 */
export function exportChecks(exported: ExportPackage, packageBytes: number, game: GameFilesBySize | null, installedGameVersion: string | null): ExportCheck[] {
  const checks: ExportCheck[] = repeatedSeeds(exported.patchText).map(({ seed, count }) => ({ kind: "repeatedSeed", level: "error", seed, count }));
  checks.push(...emptyBlocks(exported).map(emptyBlockCheck));
  if (game !== null) {
    checks.push(...identicalGameFiles(packageFiles(exported), game).map(({ file, gamePath }) => ({ kind: "gameFile", level: "warning", file, gamePath }) as const));
  }
  if (packageBytes > BIG_PACKAGE_BYTES) {
    checks.push({ kind: "bigPackage", level: "warning", bytes: packageBytes });
  }
  const made = parseBnzon(exported.patchText).gameVersion;
  if (installedGameVersion !== null && made !== "" && made !== installedGameVersion) {
    checks.push({ kind: "otherGameVersion", level: "warning", made, installed: installedGameVersion });
  }
  return checks;
}
