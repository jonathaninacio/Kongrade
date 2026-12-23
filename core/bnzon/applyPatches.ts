/**
 * Kongrade Patcher's work on several mods at once: the mods
 * are applied together, in the chain's order, and give one set of game files.
 *
 * Why together: the game has one preload list per map scenario and one resource size table. Each mod applied alone
 * would write its own version of them, and the last one installed would erase the lines and the room of the others.
 * Here each mod reads the game as the mods before it left it (their files over the user's game files), so:
 *   - a preload list keeps the lines of every mod (a line already there is not added twice);
 *   - the size table keeps the room every mod gave: a file changed again keeps its margin, never less room;
 *   - a map changed by several mods holds all their changes.
 *
 * A mod that fails is named, with its place in the chain. When it would apply alone on the game, it conflicts with
 * the mods before it (they change the same object, the same value, or add the same file), and the message says so.
 * A mod may not change a file that an earlier mod added (its new pieces, for example): that is a conflict too.
 *
 * Nothing is written to disk here: the caller gets the files and decides what to do with them.
 */

import type { InstalledVersions } from "../game/installedVersions.ts";
import { compressZstd } from "../formats/zstd.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { PatchSession, type PatchResult, type PieceProgress } from "./applyPatch.ts";
import type { BnzonPatch } from "./bnzonTypes.ts";
import type { ExitStopper } from "./patchTunnels.ts";
import { floorAboveOf, isNoStack, placeSublayer, type FloorAbove } from "./placeSublayer.ts";

/** A mod to apply: its patch, the files of its package, and a name for the messages (its file name, say). */
export interface ModToApply {
  readonly name: string;
  readonly patch: BnzonPatch;
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

export interface ModsResult {
  /** Every changed or new game file, by game path, as the game stores them (compressed when it ends with ".zs"). */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** For each mod, in order: its name, one line per operation, and its version warnings. */
  readonly mods: readonly { readonly name: string; readonly report: readonly string[]; readonly warnings: readonly string[] }[];
}

/** The user's game files with the files of the mods applied so far over them (all uncompressed). */
class LayeredSource implements GameFileSource {
  readonly changed = new Map<string, Uint8Array>();
  private readonly game: GameFileSource;

  constructor(game: GameFileSource) {
    this.game = game;
  }

  has(gamePath: string): boolean {
    return this.changed.has(gamePath) || this.game.has(gamePath);
  }

  readFile(gamePath: string): Uint8Array {
    return this.changed.get(gamePath) ?? this.game.readFile(gamePath);
  }

  /** The game's own files (a mod's new files are not among them). */
  listPaths(): string[] {
    return this.game.listPaths?.() ?? [];
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** True when the mod applies alone on the game (to tell a conflict with the mods before it from a mod that fails). */
function appliesAlone(mod: ModToApply, game: GameFileSource, installed: InstalledVersions | null): boolean {
  try {
    new PatchSession(game, mod.patch.idNamespace, mod.assets).applyPatch(mod.patch, installed, false);
    return true;
  } catch {
    return false;
  }
}

/** How far applying the mods has gone: a fraction (0 to 1) and what is being done. */
export interface PatchProgress {
  readonly fraction: number;
  readonly step: PatchStep;
}

/**
 * What is being done: a mod applied (by its name, its position, how many; the voxel piece being built, or null before
 * its first one or when it has none), or the files compressed.
 */
export type PatchStep =
  | { readonly kind: "mod"; readonly name: string; readonly index: number; readonly count: number; readonly piece: PieceProgress | null }
  | { readonly kind: "compress"; readonly done: number; readonly count: number };

/** The share of the work done once every mod is applied (the rest is compressing their files). */
const MODS_SHARE = 0.75;

/**
 * Applies the mods in order, each over what the ones before it made. Throws, naming the mod, when one fails or
 * conflicts with the mods before it.
 */
export function applyBnzonPatches(mods: readonly ModToApply[], game: GameFileSource, installed: InstalledVersions | null = null): ModsResult {
  const steps = applyBnzonPatchSteps(mods, game, installed);
  for (;;) {
    const next = steps.next();
    if (next.done === true) {
      return next.value;
    }
  }
}

/**
 * The same work, step by step: it yields its progress before each mod, before each voxel piece a mod builds, and while it
 * compresses the files, so that a caller can show it and let other work run in between (Kongrade Patcher's Install).
 * Each mod's share of the bar is its number of voxel pieces (the long part) plus one: the light modatory mod passes fast.
 */
export function* applyBnzonPatchSteps(
  mods: readonly ModToApply[],
  game: GameFileSource,
  installed: InstalledVersions | null = null,
): Generator<PatchProgress, ModsResult> {
  const layered = new LayeredSource(game);
  /** The files that a mod added (not in the game), by path: the mod that added them. */
  const addedBy = new Map<string, string>();
  const reports: { name: string; report: readonly string[]; warnings: readonly string[] }[] = [];
  /** The floor the next sublayer mod goes under (core/bnzon/placeSublayer.ts): the last one made. */
  let above: FloorAbove | null = null;
  /** The "No stack" mod that ended the stack (a risky mod without a tunnel OUT, on the floor's map), or null. */
  let stackEndedBy: string | null = null;
  const weights = mods.map((mod) => 1 + mod.patch.operations.filter((operation) => operation.operation === "addVoxelPiece").length);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let weightBefore = 0;
  for (const [index, mod] of mods.entries()) {
    const before = weightBefore;
    const weight = weights[index] ?? 1;
    weightBefore += weight;
    /** The bar at `part` (0 to 1) of this mod's share. */
    const at = (part: number): number => (MODS_SHARE * (before + weight * part)) / totalWeight;
    const modStep = { kind: "mod", name: mod.name, index, count: mods.length } as const;
    yield { fraction: at(0), step: { ...modStep, piece: null } };
    const where = `Mod "${mod.name}" (${index + 1} of ${mods.length})`;
    // An exit tunnel is open when a sublayer mod comes after it in the list (it goes under), plugged otherwise: nothing
    // follows the last floor.
    const plugged = !mods.slice(index + 1).some((later) => later.patch.kind === "sublayer");
    let result: PatchResult;
    let stopper: ExitStopper | null = null;
    try {
      let patch = mod.patch;
      if (patch.kind === "sublayer") {
        if (above === null) {
          throw new Error(
            stackEndedBy !== null
              ? `it is a sublayer mod, and it comes after "${stackEndedBy}", a No stack mod (a risky mod without a tunnel OUT): no sublayer mod goes under it. Move it before "${stackEndedBy}" in the list, or remove it.`
              : "it is a sublayer mod, and no mod before it makes a floor with an exit tunnel to go under (the modatory mod does).",
          );
        }
        const placed = placeSublayer(patch, above, plugged);
        patch = placed.patch;
        above = placed.floor;
        stopper = placed.stopper;
      } else if (isNoStack(patch) && above !== null && patch.map === above.map) {
        // A No stack mod on the floors' map: nothing goes under it.
        above = null;
        stackEndedBy = mod.name;
      } else {
        const made = floorAboveOf(patch);
        if (made !== null) {
          above = made;
          stackEndedBy = null;
        }
      }
      const steps = new PatchSession(layered, mod.patch.idNamespace, mod.assets).applyPatchSteps(patch, installed, false, plugged, stopper);
      for (;;) {
        const next = steps.next();
        if (next.done === true) {
          result = next.value;
          break;
        }
        // The pieces fill the mod's share; the last part is left for assembling its files.
        yield { fraction: at(next.value.done / (next.value.count + 1)), step: { ...modStep, piece: next.value } };
      }
    } catch (error: unknown) {
      const earlier = mods.slice(0, index).map((other) => `"${other.name}"`);
      if (earlier.length > 0 && appliesAlone(mod, game, installed)) {
        throw new Error(`${where} conflicts with the mods before it (${earlier.join(", ")}): ${messageOf(error)}`);
      }
      throw new Error(`${where}: ${messageOf(error)}`);
    }
    for (const gamePath of result.files.keys()) {
      const owner = addedBy.get(gamePath);
      if (owner !== undefined) {
        throw new Error(`${where} conflicts with the mod "${owner}": both write the file "${gamePath}", which "${owner}" adds.`);
      }
    }
    for (const [gamePath, data] of result.files) {
      if (!game.has(gamePath)) {
        addedBy.set(gamePath, mod.name);
      }
      layered.changed.set(gamePath, data);
    }
    reports.push({ name: mod.name, report: result.report, warnings: result.warnings });
  }
  const files = new Map<string, Uint8Array>();
  const count = layered.changed.size;
  for (const [gamePath, data] of layered.changed) {
    yield { fraction: MODS_SHARE + ((1 - MODS_SHARE) * files.size) / Math.max(1, count), step: { kind: "compress", done: files.size, count } };
    files.set(gamePath, gamePath.endsWith(".zs") ? compressZstd(data) : data);
  }
  return { files, mods: reports };
}
