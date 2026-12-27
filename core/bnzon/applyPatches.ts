/**
 * Applies the mods of a list together, in their order. They give one set of game files.
 *
 * Several mods change the same files of the game, such as the list of the files that a map loads. So each mod reads the
 * game as the earlier ones left it. Applied alone, each mod would write its own version of these files, and the last
 * one would erase the others.
 *
 * Nothing is written on the disk here: the caller gets the changed files, and decides what to do with them.
 */

import { errorMessage } from "../errorMessage.ts";
import { compressZstd } from "../formats/zstd.ts";
import type { InstalledVersions } from "../game/installedVersions.ts";
import { LayeredSource } from "../maps/layeredSource.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { type PatchResult, PatchRun, type PieceProgress } from "./apply/patchRun.ts";
import { runPatch, runPatchSteps } from "./applyPatch.ts";
import { FloorStack } from "./floorStack.ts";
import type { BnzonPatch } from "./patchTypes.ts";

export interface ModToApply {
  /** Its name in the messages. */
  readonly name: string;
  readonly patch: BnzonPatch;
  /** The other files of its package, by their path. */
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

export interface AppliedMod {
  readonly name: string;
  /** One line for each operation. */
  readonly report: readonly string[];
  readonly warnings: readonly string[];
}

export interface ModsResult {
  /** The changed files, by their path in the game, compressed as the game has them. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly mods: readonly AppliedMod[];
}

export interface PatchProgress {
  /** From 0 to 1. */
  readonly fraction: number;
  readonly step: PatchStep;
}

/** What the patcher is doing: it applies a mod, or it compresses the files. */
export type PatchStep =
  | {
      readonly kind: "mod";
      readonly name: string;
      readonly index: number;
      readonly count: number;
      /** The voxel piece that it is making. Null: it has not started one. */
      readonly piece: PieceProgress | null;
    }
  | { readonly kind: "compress"; readonly done: number; readonly count: number };

/** The part of the progress that the mods take. The compression of the files takes the rest. */
const MODS_SHARE = 0.75;

/** Applies the mods. The error names the mod that cannot be applied. `onProgress` hears each step. */
export function applyBnzonPatches(
  mods: readonly ModToApply[],
  game: GameFileSource,
  installed: InstalledVersions | null = null,
  onProgress: (progress: PatchProgress) => void = () => undefined,
): ModsResult {
  const steps = patchSteps(mods, game, installed);
  for (;;) {
    const next = steps.next();
    if (next.done === true) {
      return next.value;
    }
    onProgress(next.value);
  }
}

/** What the mods have done so far. */
interface ModChain {
  readonly mods: readonly ModToApply[];
  readonly game: GameFileSource;
  readonly installed: InstalledVersions | null;
  /** The game, with the files that the earlier mods changed. */
  readonly files: LayeredSource;
  readonly floors: FloorStack;
  /** The files that are not in the game, with the name of the mod that added each one. */
  readonly addedBy: Map<string, string>;
}

function* patchSteps(mods: readonly ModToApply[], game: GameFileSource, installed: InstalledVersions | null): Generator<PatchProgress, ModsResult> {
  const chain: ModChain = { mods, game, installed, files: new LayeredSource(game), floors: new FloorStack(), addedBy: new Map() };
  const applied: AppliedMod[] = [];
  for (const [index, mod] of mods.entries()) {
    yield modProgress(mods, index, null);
    const { files, report, warnings } = yield* applyMod(chain, index, mod);
    keepFiles(chain, index, mod, files);
    applied.push({ name: mod.name, report, warnings });
  }
  return { files: yield* compressFiles(chain.files.changed), mods: applied };
}

/** How long a mod takes, compared to the others. The voxel pieces take most of the time. */
function weightOf({ patch }: ModToApply): number {
  return 1 + patch.operations.filter(({ operation }) => operation === "addVoxelPiece").length;
}

function modProgress(mods: readonly ModToApply[], index: number, piece: PieceProgress | null): PatchProgress {
  const weights = mods.map(weightOf);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const before = weights.slice(0, index).reduce((sum, weight) => sum + weight, 0);
  // The end of a mod is not a piece: the patcher gathers the changed files.
  const partDone = piece === null ? 0 : piece.done / (piece.count + 1);
  const fraction = (MODS_SHARE * (before + (weights[index] ?? 1) * partDone)) / total;
  return { fraction, step: { kind: "mod", name: mods[index]?.name ?? "", index, count: mods.length, piece } };
}

function whereIs({ mods }: ModChain, index: number, { name }: ModToApply): string {
  return `Mod "${name}" (${index + 1} of ${mods.length})`;
}

function* applyMod(chain: ModChain, index: number, mod: ModToApply): Generator<PatchProgress, PatchResult> {
  const { mods, installed, files, floors } = chain;
  // The exit tunnel of a mod is open when a sublayer comes after it.
  const tunnelsPlugged = !mods.slice(index + 1).some(({ patch }) => patch.kind === "sublayer");
  try {
    const { patch, stopper } = floors.place(mod.name, mod.patch, tunnelsPlugged);
    const run = new PatchRun(files, mod.patch.idNamespace, mod.assets);
    const steps = runPatchSteps(run, patch, { installed, compress: false, tunnelsPlugged, stopper });
    for (;;) {
      const next = steps.next();
      if (next.done === true) {
        return next.value;
      }
      yield modProgress(mods, index, next.value);
    }
  } catch (error: unknown) {
    const where = whereIs(chain, index, mod);
    const earlier = mods.slice(0, index).map(({ name }) => `"${name}"`);
    if (earlier.length > 0 && appliesAlone(chain, mod)) {
      throw new Error(`${where} conflicts with the mods before it (${earlier.join(", ")}): ${errorMessage(error)}`);
    }
    throw new Error(`${where}: ${errorMessage(error)}`);
  }
}

/** True when a mod can be applied without the earlier ones. When it fails after them, it conflicts with them. */
function appliesAlone({ game, installed }: ModChain, { patch, assets }: ModToApply): boolean {
  try {
    runPatch(new PatchRun(game, patch.idNamespace, assets), patch, { installed, compress: false });
    return true;
  } catch {
    return false;
  }
}

/** Puts the files of a mod over the game, for the next mods. A mod cannot change a file that an earlier mod added. */
function keepFiles(chain: ModChain, index: number, mod: ModToApply, changed: ReadonlyMap<string, Uint8Array>): void {
  const { game, files, addedBy } = chain;
  for (const path of changed.keys()) {
    const owner = addedBy.get(path);
    if (owner !== undefined) {
      throw new Error(`${whereIs(chain, index, mod)} conflicts with the mod "${owner}": both write the file "${path}", which "${owner}" adds.`);
    }
  }
  for (const [path, data] of changed) {
    if (!game.has(path)) {
      addedBy.set(path, mod.name);
    }
    files.changed.set(path, data);
  }
}

/** Compresses the files whose name ends with ".zs", as the game has them. */
function* compressFiles(changed: ReadonlyMap<string, Uint8Array>): Generator<PatchProgress, ReadonlyMap<string, Uint8Array>> {
  const count = changed.size;
  const files = new Map<string, Uint8Array>();
  for (const [path, data] of changed) {
    const done = files.size;
    yield { fraction: MODS_SHARE + ((1 - MODS_SHARE) * done) / count, step: { kind: "compress", done, count } };
    files.set(path, path.endsWith(".zs") ? compressZstd(data) : data);
  }
  return files;
}
