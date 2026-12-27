/**
 * The mods of the patcher: the ones that the user imported, in their order, and what the game has of each one.
 *
 * All the versions of a mod have the same id. Importing another version of a mod replaces the one of the list, at the
 * same place. When the mod is from another author, the user can also keep both (`modCopy.ts`).
 *
 * A mod that this version of the patcher cannot read stays in the list, so that the user can remove it. Nothing can be
 * installed until then.
 */

import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { readBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { type BnzonPatch, SUBLAYER_MAP } from "../../core/bnzon/patchTypes.ts";
import { isRiskyPatch } from "../../core/bnzon/riskyPatch.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { withItemAt } from "../../core/lists.ts";
import { remember } from "../../core/remember.ts";
import type { ImportProposal, MapChain, ModCard, ModSummary } from "../patcherTypes.ts";
import { type InstallItem, installItem, installPlan } from "./installPlan.ts";
import { LibraryFiles } from "./libraryFiles.ts";
import { type LibraryEntry, type LibraryState, readLibraryState, STATE_FILE_NAME, writeLibraryState } from "./libraryState.ts";
import { MODATORY_FOLDER_NAME, type ModatoryMod, readModatoryMod } from "./modatoryMod.ts";
import { cardOf, modatoryCard, nameOf } from "./modCard.ts";
import { copyNamespace, packageAsCopy } from "./modCopy.ts";
import { summaryOf } from "./modSummary.ts";
import { riskyRefusal, unreadableRefusal } from "./refusals.ts";

/** In the folder of the patcher, the folder of the imported mods. */
export const LIBRARY_FOLDER_NAME = "mods";

/** A file that the user chose. */
export interface ModFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface ImportOptions {
  /** Without the risky mode, a risky mod is refused. */
  readonly riskyMode: boolean;
  /** True to keep the mod of the other author, and to add this one right under it. */
  readonly asCopy?: boolean;
}

/** The mod of the list that an import would replace, or the one of another author with the same id. */
type SameMod = Pick<ImportProposal, "kind" | "inList"> & { readonly id: string };

export class ModLibrary {
  readonly #folder: string;
  readonly #files: LibraryFiles;
  readonly #modatoryFolders: readonly string[];
  #state: LibraryState;

  /** `shippedModatory` is the folder of the mandatory mod that comes with the patcher. */
  constructor(folder: string, shippedModatory?: string) {
    this.#folder = folder;
    this.#files = new LibraryFiles(join(folder, LIBRARY_FOLDER_NAME));
    this.#modatoryFolders = [this.modatoryFolder, ...(shippedModatory === undefined ? [] : [shippedModatory])];
    const { mods, installed } = readLibraryState(this.#statePath);
    // The user can delete a file by hand.
    this.#state = { mods: mods.filter((entry) => this.#files.has(entry)), installed };
  }

  get #statePath(): string {
    return join(this.#folder, STATE_FILE_NAME);
  }

  #save(changes: Partial<LibraryState>): void {
    this.#state = { ...this.#state, ...changes };
    writeLibraryState(this.#statePath, this.#state);
  }

  // ---------- The mandatory mod ----------

  /** Where a user can put another mandatory mod than the one that comes with the patcher. */
  get modatoryFolder(): string {
    return join(this.#folder, MODATORY_FOLDER_NAME);
  }

  /** True when the folder was not there. The caller then hides it. */
  makeModatoryFolder(): boolean {
    if (existsSync(this.modatoryFolder)) {
      return false;
    }
    mkdirSync(this.modatoryFolder, { recursive: true });
    return true;
  }

  /** Null when there is none. */
  readModatory(): ModatoryMod | null {
    return readModatoryMod(this.#modatoryFolders);
  }

  /** Also null when it cannot be read. The window says why in another place. */
  #modatoryOrNull(): ModatoryMod | null {
    try {
      return this.readModatory();
    } catch {
      return null;
    }
  }

  // ---------- The list ----------

  /** The mods by map of the game, in the order of the list. The mandatory mod is the first of its map. */
  chains(modatory: ModatoryMod | null): MapChain[] {
    return [...this.#entriesByMap(modatory)].map(([map, entries]) => {
      const first = modatory?.patch.map === map ? [modatoryCard(modatory, this.#state.installed.get(modatory.patch.idNamespace))] : [];
      return { map, mods: [...first, ...entries.map((entry) => this.#cardOf(entry))] };
    });
  }

  #cardOf(entry: LibraryEntry): ModCard {
    return cardOf(entry, this.#files.read(entry), this.#state.installed.get(entry.id));
  }

  #entriesByMap(modatory: ModatoryMod | null): ReadonlyMap<string, readonly LibraryEntry[]> {
    const byMap = new Map<string, LibraryEntry[]>(modatory === null ? [] : [[modatory.patch.map, []]]);
    for (const entry of this.#state.mods) {
      const map = this.#files.read(entry).patch?.map ?? SUBLAYER_MAP;
      remember(byMap, chainMapOf(map, modatory), () => []).push(entry);
    }
    return byMap;
  }

  /** For each mod that cannot be read, what to tell the user. */
  unreadableMods(): string[] {
    return this.#state.mods.flatMap((entry) => {
      const mod = this.#files.read(entry);
      return mod.problem === null ? [] : [unreadableRefusal(nameOf(entry.id, mod), mod.problem)];
    });
  }

  /** Gives the mods of a map another order. `ids` has each of them once, without the mandatory mod. */
  reorder(map: string, ids: readonly string[]): void {
    const moved = this.#entriesByMap(this.#modatoryOrNull()).get(map) ?? [];
    const inOrder = new Set(ids.flatMap((id) => moved.find((entry) => entry.id === id) ?? []));
    if (ids.length !== moved.length || inOrder.size !== moved.length) {
      throw new Error(`The new order of the mods of "${map}" does not name each of them once.`);
    }
    // The mods of the other maps stay where they are.
    const next = inOrder.values();
    this.#save({ mods: this.#state.mods.map((entry) => (moved.includes(entry) ? (next.next().value ?? entry) : entry)) });
  }

  /** The path of the file of a mod of the list. */
  fileOf(id: string): string {
    const entry = this.#entryOf(id);
    if (entry === undefined) {
      throw new Error(`No imported mod is "${id}": it may have been removed already.`);
    }
    return this.#files.pathOf(entry);
  }

  /**
   * Takes a mod off the list. Its file stays: the caller puts it in the recycle bin. The game keeps the mod until the
   * next install.
   */
  remove(id: string): void {
    this.#save({ mods: this.#state.mods.filter((entry) => entry.id !== id) });
  }

  #entryOf(id: string): LibraryEntry | undefined {
    return this.#state.mods.find((entry) => entry.id === id);
  }

  // ---------- Import ----------

  /** What an import would do. It changes nothing. `yours` are the versions of this computer. */
  proposalOf(file: ModFile, { riskyMode }: ImportOptions, yours: ModSummary["yours"]): ImportProposal {
    const patch = this.#readImported(file, riskyMode);
    const { kind, inList } = this.#sameModAs(patch);
    return { kind, inList, summary: summaryOf(patch, chainMapOf(patch.map, this.#modatoryOrNull()), yours) };
  }

  /** Adds a mod to the list, and gives its id. When it is there already, the new version takes its place. */
  importMod(file: ModFile, { riskyMode, asCopy = false }: ImportOptions): string {
    const patch = this.#readImported(file, riskyMode);
    const copyId = copyNamespace(patch.idNamespace, patch.author);
    if (!asCopy && this.#sameModAs(patch).id !== copyId) {
      return this.#add(file.bytes, patch);
    }
    const bytes = packageAsCopy(file.bytes, copyId);
    return this.#add(bytes, readBnzmap(bytes).patch, patch.idNamespace);
  }

  /** Stops when the patcher cannot take the file, and says why. */
  #readImported({ name, bytes }: ModFile, riskyMode: boolean): BnzonPatch {
    const patch = readPatch(name, bytes);
    if (isRiskyPatch(patch) && !riskyMode) {
      throw new Error(riskyRefusal(patch.name));
    }
    if (patch.idNamespace === this.#modatoryOrNull()?.patch.idNamespace) {
      throw new Error(`"${name}" says it is the mandatory mod: that one comes with Kongrade Patcher and is never imported.`);
    }
    return patch;
  }

  /** A mod that was added as a copy is updated by the next versions of the same author. */
  #sameModAs({ idNamespace, author }: BnzonPatch): SameMod {
    const same = this.#authorOf(idNamespace);
    if (same === null || same.author === author) {
      return { kind: same === null ? "new" : "update", inList: same, id: idNamespace };
    }
    const copyId = copyNamespace(idNamespace, author);
    const copy = this.#authorOf(copyId);
    return copy === null ? { kind: "otherAuthor", inList: same, id: idNamespace } : { kind: "update", inList: copy, id: copyId };
  }

  /** Null when no mod of the list has this id. */
  #authorOf(id: string): ImportProposal["inList"] {
    const entry = this.#entryOf(id);
    if (entry === undefined) {
      return null;
    }
    const { author, version } = this.#cardOf(entry);
    return { author, version };
  }

  /** Puts a mod in the place of its other version, or right under the mod `above`, or at the end. */
  #add(bytes: Uint8Array, patch: BnzonPatch, above?: string): string {
    const { mods } = this.#state;
    const entry = this.#files.add(bytes, patch);
    const place = mods.findIndex(({ id }) => id === entry.id);
    const old = mods[place];
    if (old !== undefined) {
      this.#save({ mods: withItemAt(mods, place, entry) });
      if (old.file !== entry.file) {
        this.#files.remove(old);
      }
      return entry.id;
    }
    const placeAbove = mods.findIndex(({ id }) => id === above);
    this.#save({ mods: mods.toSpliced(placeAbove === -1 ? mods.length : placeAbove + 1, 0, entry) });
    return entry.id;
  }

  // ---------- Install ----------

  /** The mods to install, in their order. `modatory` is null when the user leaves the mandatory mod out. */
  installPlan(modatory: ModatoryMod | null, { riskyMode }: Pick<ImportOptions, "riskyMode">): InstallItem[] {
    const [unreadable] = this.unreadableMods();
    if (unreadable !== undefined) {
      throw new Error(unreadable);
    }
    const entries = [...this.#entriesByMap(modatory).values()].flat();
    const mods = entries.map((entry) => installItem({ ...this.#files.open(entry), sha256: entry.sha256 }));
    return installPlan({ mods, modatory, riskyMode });
  }

  /** Remembers what the game has now. A mod that is not in `items` is no longer installed. */
  recordInstalled(items: readonly InstallItem[]): void {
    this.#save({ installed: new Map(items.map(({ id, sha256, version }) => [id, { sha256, version }])) });
  }
}

/** The map of the game that DK comes from. The sublayers are under the map of the mandatory mod. */
export function chainMapOf(map: string, modatory: { readonly patch: Pick<BnzonPatch, "map"> } | null): string {
  return map === SUBLAYER_MAP && modatory !== null ? modatory.patch.map : map;
}

function readPatch(name: string, bytes: Uint8Array): BnzonPatch {
  try {
    return readBnzmap(bytes).patch;
  } catch (error: unknown) {
    throw new Error(`"${name}" is not a mod Kongrade Patcher can read: ${errorMessage(error)}`);
  }
}
