/**
 * Applies a patch to the game files of the player. A patch is what the ".bnzon" file of a mod asks for.
 *
 * Its operations run in order, so each one sees what the earlier ones did. The patcher stops when an operation does not
 * find what it changes, or when the game has another value than the patch expects.
 *
 * Nothing is written on the disk here: the caller gets the changed files, and decides what to do with them.
 */

import { errorMessage } from "../errorMessage.ts";
import type { InstalledVersions } from "../game/installedVersions.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { changedFiles } from "./apply/changedFiles.ts";
import { applyOperation } from "./apply/operations.ts";
import { type ApplyOptions, type PatchResult, PatchRun, type PieceProgress } from "./apply/patchRun.ts";
import { closeEmptyExit } from "./apply/voxelPieces.ts";
import { checkCompatibility } from "./compatibility.ts";
import type { BnzonPatch } from "./patchTypes.ts";
import type { ExitStopper } from "./tunnels/exitTunnel.ts";
import { tunnelOperations } from "./tunnels/tunnelOperations.ts";

export interface RunOptions {
  /** The versions of the player's game, to compare with the ones of the patch. Null: there is nothing to compare. */
  readonly installed: InstalledVersions | null;
  /** False: the files stay uncompressed, for another patch to read. Absent: true, except for a preview. */
  readonly compress?: boolean | undefined;
  /** False: another mod follows, so the tunnels of the patch stay open. Absent: true. */
  readonly tunnelsPlugged?: boolean | undefined;
  /** What closes the open exit of a sublayer, when the sublayer puts no ground there. */
  readonly stopper?: ExitStopper | null | undefined;
}

/** Applies a patch. */
export function runPatch(run: PatchRun, patch: BnzonPatch, options: RunOptions): PatchResult {
  const steps = runPatchSteps(run, patch, options);
  for (;;) {
    const next = steps.next();
    if (next.done === true) {
      return next.value;
    }
  }
}

/**
 * Applies a patch, step by step. It stops before each voxel piece, because a piece can take seconds: the patcher can
 * then show how far it is.
 */
export function* runPatchSteps(run: PatchRun, patch: BnzonPatch, options: RunOptions): Generator<PieceProgress, PatchResult> {
  const { installed, compress = !run.forPreview, tunnelsPlugged = true, stopper = null } = options;
  if (patch.kind === "sublayer") {
    throw new Error(`"${patch.name}" is a sublayer mod: it is applied once placed under the floor above (in a list of mods, after the modatory mod).`);
  }
  run.exitStopper = stopper;
  run.patchMap = patch.map;
  const operations = [...patch.operations, ...tunnelOperations(patch, tunnelsPlugged)];
  const compatibility = checkCompatibility(patch, installed);
  const count = operations.filter(({ operation }) => operation === "addVoxelPiece").length;
  let done = 0;
  for (const [index, operation] of operations.entries()) {
    if (operation.operation === "addVoxelPiece") {
      yield { done, count };
      done++;
    }
    try {
      applyOperation(run, operation.operation, operation);
    } catch (error: unknown) {
      const where = index < patch.operations.length ? `operation ${index + 1}` : "the declared tunnel";
      throw new Error(`${where} (${operation.operation}): ${errorMessage(error)}${compatibility.failureHint}`);
    }
  }
  closeEmptyExit(run);
  checkBananaGivers(run);
  const files = changedFiles(run, compress);
  return { files, compressed: compress, report: [...run.report], warnings: [...compatibility.warnings, ...run.warnings] };
}

function checkBananaGivers({ bananaGivers, givenBananaGivers }: PatchRun): void {
  const withoutBanana = [...bananaGivers].find((seed) => !givenBananaGivers.has(seed));
  if (withoutBanana !== undefined) {
    throw new Error(`the character "${withoutBanana}" gives a banana, but no banana of the patch is given by it ("addBanana" with "givenBy").`);
  }
}

/** Applies a patch alone to the files of a game. */
export function applyBnzonPatch(
  patch: BnzonPatch,
  source: GameFileSource,
  installed: InstalledVersions | null = null,
  assets: ReadonlyMap<string, Uint8Array> = new Map(),
  options: ApplyOptions = { forPreview: false },
): PatchResult {
  return runPatch(new PatchRun(source, patch.idNamespace, assets, options.forPreview), patch, { installed });
}
