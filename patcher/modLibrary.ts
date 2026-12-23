/**
 * Kongrade Patcher's mods: the `.bnzmap` files the user imported, kept in
 * the patcher's own folder (a mod stays when its original file is moved or deleted), their order in each game map's
 * chain, and what is installed. All of it is recorded in one state file, written whole (a new file, then renamed over
 * the old one), so a crash never leaves half a state.
 *
 * One mod is one name space (`idNamespace`): importing a mod already there replaces it (an update), at its place; one of
 * another author that says it is the same mod can also be added below it, as a copy (patcher/modCopy.ts).
 * The modatory mod is not imported: it is the `.bnzmap` of the hidden `modatory` folder, risky by force (it adds the
 * OUT tunnel at the bottom of a game map), first of its chain, never moved.
 *
 * A mod this version cannot read (made for another version of Kongrade, or damaged) stays in the list, so that the user
 * can remove it; nothing is installed while it is there.
 *
 * No window here: the main process (patcher/main.ts) asks, the tests check (tests/patcher/modLibrary.test.ts).
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { readBnzmap, readBnzmapHeader } from "../core/bnzmap/bnzmapPackage.ts";
import { SUBLAYER_MAP, type BnzonPatch } from "../core/bnzon/bnzonTypes.ts";
import { isNoStack } from "../core/bnzon/placeSublayer.ts";
import { isRiskyPatch } from "../core/bnzon/riskyPatch.ts";
import { findUnsafeNameReason } from "../core/formats/zip.ts";
import { copyNamespace, packageAsCopy } from "./modCopy.ts";
import { summaryOf } from "./modSummary.ts";
import type { ImportProposal, MapChain, ModCard, ModStatus, ModSummary } from "./patcherTypes.ts";

/** Why a sublayer mod is refused after a No stack mod (a risky mod without a tunnel OUT). */
export function noStackRefusal(name: string, noStack: string): string {
  return `"${name}" is a sublayer mod, and it comes after "${noStack}", a No stack mod (a risky mod without a tunnel OUT): no sublayer mod goes under it. Move "${name}" before it in the list, or remove it.`;
}

/** Why a risky mod is refused while the patcher's risky mode is off. */
export function riskyRefusal(name: string): string {
  return `"${name}" is a risky mod: it changes what the game already has, and can break the game's progression. Turn on the risky mode in Parameters, at About, to import and install it.`;
}

/** What to tell the user of a mod of the list that this version cannot read. */
export function unreadableRefusal(name: string, problem: string): string {
  return `"${name}" cannot be read by this version of Kongrade Patcher, so nothing can be installed. Remove it from the list with the bin on its card, or import a newer version of it. (${problem})`;
}

export const STATE_FORMAT = "kongrade-patcher-state";
export const STATE_FILE_NAME = "patcher-state.json";
/** The imported mods, below the patcher's folder. */
export const LIBRARY_FOLDER_NAME = "mods";
/** The modatory mod (a play on words, not a typo), below the patcher's folder; hidden. */
export const MODATORY_FOLDER_NAME = "modatory";
const STATE_VERSION = 1;

/** What was installed of a mod: which file (by its content), and its version then. */
export interface InstalledRecord {
  readonly sha256: string;
  readonly version: string | null;
}

/** An imported mod: its name space, its file in the library, the hash of its content. */
interface LibraryEntry {
  readonly id: string;
  readonly file: string;
  readonly sha256: string;
}

/** A mod of the library as read from its file. */
interface ShelvedMod {
  /** Its patch; when it cannot be read, its header alone (no operation), or null when that cannot be read either. */
  readonly patch: BnzonPatch | null;
  readonly preview: Uint8Array | null;
  /** Why it cannot be read; null: it can. */
  readonly problem: string | null;
}

interface PatcherState {
  /** Every imported mod, in the order of the chains (the mods of one map keep their order among themselves). */
  readonly mods: LibraryEntry[];
  /** What is installed, by mod id (the modatory mod's too). */
  readonly installed: Record<string, InstalledRecord>;
}

/** The modatory mod as read from its folder. */
export interface ModatoryMod {
  readonly patch: BnzonPatch;
  readonly sha256: string;
  /** The files of its package ("assets/"), by their path below it. */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  /** Its preview, or null. */
  readonly preview: Uint8Array | null;
}

/** A mod to install: its id, its name and version, its content's hash, its patch and its package's files. */
export interface InstallItem {
  readonly id: string;
  readonly name: string;
  readonly version: string | null;
  readonly sha256: string;
  readonly patch: BnzonPatch;
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

/** What an installation applies, in order. */
export interface InstallPlan {
  readonly items: readonly InstallItem[];
}

function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The status of a mod whose content is `sha256`, against what is installed of it. */
export function statusOf(sha256: string, installed: InstalledRecord | undefined): { status: ModStatus; installedVersion: string | null } {
  if (installed === undefined) {
    return { status: "notInstalled", installedVersion: null };
  }
  if (installed.sha256 === sha256) {
    return { status: "installed", installedVersion: null };
  }
  return { status: "update", installedVersion: installed.version };
}

/** A preview's PNG as a data: address (the window has no access to files), or null. */
export function previewAddress(preview: Uint8Array | null): string | null {
  return preview === null ? null : `data:image/png;base64,${Buffer.from(preview).toString("base64")}`;
}

export function cardOf(patch: BnzonPatch, sha256: string, mandatory: boolean, installed: InstalledRecord | undefined, preview: Uint8Array | null = null): ModCard {
  return {
    id: patch.idNamespace,
    name: patch.name,
    author: patch.author,
    version: patch.version,
    description: patch.description,
    releaseNotes: patch.releaseNotes,
    map: patch.map,
    layerCount: patch.layerCount,
    risky: isRiskyPatch(patch),
    noStack: isNoStack(patch),
    mandatory,
    ...statusOf(sha256, installed),
    preview: previewAddress(preview),
  };
}

/** The chain a mod of `map` is in: its map's, or for a sublayer mod (`SUBLAYER_MAP`) the modatory mod's map's. */
export function chainMapOf(map: string, modatory: ModatoryMod | null): string {
  return map === SUBLAYER_MAP && modatory !== null ? modatory.patch.map : map;
}

/** The name of a mod known by its name space alone: its last part ("kongrade-editor/mods/mika/Lava temple"). */
function nameOfId(id: string): string {
  return id.split("/").at(-1) ?? id;
}

/** A file name for a mod in the library: its name's plain letters, then the start of its hash (never two alike). */
function libraryFileName(name: string, sha256: string): string {
  const plain = name.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `${plain === "" ? "mod" : plain}-${sha256.slice(0, 12)}.bnzmap`;
}

function readState(path: string): PatcherState {
  if (!existsSync(path)) {
    return { mods: [], installed: {} };
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, "utf-8"));
  } catch (error: unknown) {
    throw new Error(`Kongrade Patcher's state file "${path}" cannot be read: ${messageOf(error)}`);
  }
  if (typeof json !== "object" || json === null || (json as Record<string, unknown>)["format"] !== STATE_FORMAT) {
    throw new Error(`"${path}" is not a state file of Kongrade Patcher.`);
  }
  const record = json as Record<string, unknown>;
  const mods: LibraryEntry[] = [];
  for (const mod of Array.isArray(record["mods"]) ? (record["mods"] as unknown[]) : []) {
    if (typeof mod !== "object" || mod === null) {
      continue;
    }
    const { id, file, sha256 } = mod as Record<string, unknown>;
    // The file is one of the library folder, by its name alone: a state file changed by hand never leads elsewhere.
    if (typeof id === "string" && typeof file === "string" && typeof sha256 === "string" && !file.includes("/") && findUnsafeNameReason(file) === null) {
      mods.push({ id, file, sha256 });
    }
  }
  const installed: [string, InstalledRecord][] = [];
  const installedJson = record["installed"];
  if (typeof installedJson === "object" && installedJson !== null) {
    for (const [id, value] of Object.entries(installedJson)) {
      if (typeof value !== "object" || value === null) {
        continue;
      }
      const { sha256, version } = value as Record<string, unknown>;
      if (typeof sha256 === "string" && (typeof version === "string" || version === null)) {
        installed.push([id, { sha256, version }]);
      }
    }
  }
  return { mods, installed: Object.fromEntries(installed) };
}

export class ModLibrary {
  /** The patcher's own folder (its profile): the state file, the library, the modatory folder. */
  readonly folder: string;
  private state: PatcherState;
  /** The mods read so far, by content hash (a file of the library never changes: a new content is a new file). */
  private readonly shelved = new Map<string, ShelvedMod>();

  /**
   * `shippedModatoryFolder`: the modatory mod shipped with the patcher (in its own files, `patcher/modatory`), used while
   * the profile's hidden modatory folder has none (a user replaces it only by putting a mod there).
   */
  constructor(folder: string, shippedModatoryFolder: string | null = null) {
    this.folder = folder;
    this.shippedModatoryFolder = shippedModatoryFolder;
    const state = readState(this.statePath);
    // A mod whose file is gone (removed by hand) is no longer in the library.
    this.state = { mods: state.mods.filter((mod) => existsSync(join(this.libraryFolder, mod.file))), installed: state.installed };
  }

  get statePath(): string {
    return join(this.folder, STATE_FILE_NAME);
  }

  get libraryFolder(): string {
    return join(this.folder, LIBRARY_FOLDER_NAME);
  }

  private readonly shippedModatoryFolder: string | null;

  get modatoryFolder(): string {
    return join(this.folder, MODATORY_FOLDER_NAME);
  }

  /** Makes the modatory folder when it does not exist yet; true when it was made (the caller hides it). */
  makeModatoryFolder(): boolean {
    if (existsSync(this.modatoryFolder)) {
      return false;
    }
    mkdirSync(this.modatoryFolder, { recursive: true });
    return true;
  }

  private save(): void {
    mkdirSync(this.folder, { recursive: true });
    const text = `${JSON.stringify({ format: STATE_FORMAT, version: STATE_VERSION, ...this.state }, null, 2)}\n`;
    const next = `${this.statePath}.next`;
    writeFileSync(next, text, "utf-8");
    renameSync(next, this.statePath);
  }

  private modOf(entry: LibraryEntry): ShelvedMod {
    const known = this.shelved.get(entry.sha256);
    if (known !== undefined) {
      return known;
    }
    const bytes = readFileSync(join(this.libraryFolder, entry.file));
    let mod: ShelvedMod;
    try {
      const { patch, preview } = readBnzmap(bytes);
      mod = { patch, preview, problem: null };
    } catch (error: unknown) {
      const problem = messageOf(error);
      try {
        mod = { ...readBnzmapHeader(bytes), problem };
      } catch {
        mod = { patch: null, preview: null, problem };
      }
    }
    this.shelved.set(entry.sha256, mod);
    return mod;
  }

  /** The map of a mod (a mod whose header cannot be read is listed with the sublayer mods). */
  private mapOf(entry: LibraryEntry): string {
    return this.modOf(entry).patch?.map ?? SUBLAYER_MAP;
  }

  private cardOfEntry(entry: LibraryEntry): ModCard {
    const { patch, preview, problem } = this.modOf(entry);
    const installed = this.installedOf(entry.id);
    if (patch !== null) {
      const card = cardOf(patch, entry.sha256, false, installed, preview);
      // Without its operations, whether it has a tunnel OUT is not known.
      return problem === null ? card : { ...card, noStack: false };
    }
    return {
      id: entry.id,
      name: nameOfId(entry.id),
      author: "unknown",
      version: null,
      description: null,
      releaseNotes: null,
      map: SUBLAYER_MAP,
      layerCount: 1,
      risky: false,
      noStack: false,
      mandatory: false,
      ...statusOf(entry.sha256, installed),
      preview: null,
    };
  }

  /** What is installed of a mod: only its own record (an id can be any text, "constructor" too). */
  private installedOf(id: string): InstalledRecord | undefined {
    return Object.hasOwn(this.state.installed, id) ? this.state.installed[id] : undefined;
  }

  /** The mandatory mod's id; null when there is none to read. */
  private modatoryId(): string | null {
    try {
      return this.readModatory()?.patch.idNamespace ?? null;
    } catch {
      return null;
    }
  }

  /** For each mod of the list that this version cannot read, what to tell the user. */
  unreadableMods(): string[] {
    return this.state.mods.flatMap((entry) => {
      const { patch, problem } = this.modOf(entry);
      return problem === null ? [] : [unreadableRefusal(patch?.name ?? nameOfId(entry.id), problem)];
    });
  }

  /**
   * Imports a `.bnzmap` (its bytes, and its file name for the messages). A mod already in the library (same name space)
   * is replaced at its place: it is an update. Throws, with a message for the user, when the file is not a mod the
   * patcher takes. A risky mod is taken only with `allowRisky` (the patcher's risky mode, Parameters, About). Returns
   * the mod's id.
   */
  importPackage(bytes: Uint8Array, fileName: string, allowRisky = false): string {
    return this.shelve(bytes, this.readImported(bytes, fileName, allowRisky), null);
  }

  /**
   * Imports a mod that says it is one of the list, but from another author, as a mod of its own right below that one
   * ("Add a copy"). The same author's next version then updates the copy. Returns the copy's id.
   */
  importCopy(bytes: Uint8Array, fileName: string, allowRisky = false): string {
    const { idNamespace, author } = this.readImported(bytes, fileName, allowRisky);
    const copy = packageAsCopy(bytes, copyNamespace(idNamespace, author));
    return this.shelve(copy, readBnzmap(copy).patch, idNamespace);
  }

  /**
   * What importing `bytes` would do, for the window to say before it is done; nothing is changed. Throws as
   * `importPackage` does. A copy already added of that author's mod is what a new version of it updates.
   */
  proposalOf(bytes: Uint8Array, fileName: string, allowRisky: boolean, yours: ModSummary["yours"]): ImportProposal {
    const patch = this.readImported(bytes, fileName, allowRisky);
    let modatory: ModatoryMod | null = null;
    try {
      modatory = this.readModatory();
    } catch {
      // Said elsewhere (the window's problem line).
    }
    const summary = summaryOf(patch, chainMapOf(patch.map, modatory), yours);
    const same = this.listed(patch.idNamespace);
    if (same === null) {
      return { kind: "new", inList: null, summary };
    }
    const copy = same.author === patch.author ? null : this.listed(copyNamespace(patch.idNamespace, patch.author));
    return { kind: same.author === patch.author || copy !== null ? "update" : "otherAuthor", inList: copy ?? same, summary };
  }

  /**
   * Imports a mod as its proposal said: added, or an update of the one in the list, which may be that author's copy;
   * `asCopy`: below the other author's. Returns the mod's id.
   */
  importChosen(bytes: Uint8Array, fileName: string, allowRisky: boolean, asCopy: boolean): string {
    const { idNamespace, author } = this.readImported(bytes, fileName, allowRisky);
    const same = this.listed(idNamespace);
    const updatesCopy = same !== null && same.author !== author && this.listed(copyNamespace(idNamespace, author)) !== null;
    return asCopy || updatesCopy ? this.importCopy(bytes, fileName, allowRisky) : this.importPackage(bytes, fileName, allowRisky);
  }

  /** The author and the version of a mod of the list; null: it is not in it. */
  private listed(id: string): { readonly author: string; readonly version: string | null } | null {
    const entry = this.state.mods.find((mod) => mod.id === id);
    if (entry === undefined) {
      return null;
    }
    const { author, version } = this.cardOfEntry(entry);
    return { author, version };
  }

  /** The patch of a `.bnzmap` to import, checked. */
  private readImported(bytes: Uint8Array, fileName: string, allowRisky: boolean): BnzonPatch {
    let patch: BnzonPatch;
    try {
      patch = readBnzmap(bytes).patch;
    } catch (error: unknown) {
      throw new Error(`"${fileName}" is not a mod Kongrade Patcher can read: ${messageOf(error)}`);
    }
    if (isRiskyPatch(patch) && !allowRisky) {
      throw new Error(riskyRefusal(patch.name));
    }
    if (patch.idNamespace === this.modatoryId()) {
      throw new Error(`"${fileName}" says it is the mandatory mod: that one comes with Kongrade Patcher and is never imported.`);
    }
    return patch;
  }

  /** Keeps a mod's file and puts it in the list: at its place when it is there, else right below `below`, else last. */
  private shelve(bytes: Uint8Array, patch: BnzonPatch, below: string | null): string {
    const sha256 = sha256Of(bytes);
    const file = libraryFileName(patch.name, sha256);
    mkdirSync(this.libraryFolder, { recursive: true });
    writeFileSync(join(this.libraryFolder, file), bytes);
    const entry: LibraryEntry = { id: patch.idNamespace, file, sha256 };
    const place = this.state.mods.findIndex((mod) => mod.id === entry.id);
    if (place === -1) {
      const above = this.state.mods.findIndex((mod) => mod.id === below);
      this.state.mods.splice(above === -1 ? this.state.mods.length : above + 1, 0, entry);
    } else {
      const old = this.state.mods[place];
      this.state.mods[place] = entry;
      if (old !== undefined && old.file !== file) {
        rmSync(join(this.libraryFolder, old.file), { force: true });
      }
    }
    this.save();
    return entry.id;
  }

  /** Puts the mods of `map`'s chain in the order of `ids`, which must name each of them once. */
  reorder(map: string, ids: readonly string[]): void {
    // A modatory mod that cannot be read keeps no sublayer mod in its chain (the window says why elsewhere).
    let modatory: ModatoryMod | null = null;
    try {
      modatory = this.readModatory();
    } catch {
      modatory = null;
    }
    const ofMap = this.state.mods.filter((mod) => chainMapOf(this.mapOf(mod), modatory) === map);
    const byId = new Map(ofMap.map((mod) => [mod.id, mod]));
    if (ids.length !== ofMap.length || new Set(ids).size !== ids.length || !ids.every((id) => byId.has(id))) {
      throw new Error(`The new order of the mods of "${map}" does not name each of them once.`);
    }
    let next = 0;
    const mods = this.state.mods.map((mod) => {
      if (!byId.has(mod.id)) {
        return mod;
      }
      const placed = byId.get(ids[next++] ?? "");
      if (placed === undefined) {
        throw new Error("Unreachable: every id was checked.");
      }
      return placed;
    });
    this.state = { mods, installed: this.state.installed };
    this.save();
  }

  /** The file of an imported mod in the library. Throws when no mod has that id (the modatory mod is not imported). */
  fileOf(id: string): string {
    const entry = this.state.mods.find((mod) => mod.id === id);
    if (entry === undefined) {
      throw new Error(`No imported mod is "${id}": it may have been removed already.`);
    }
    return join(this.libraryFolder, entry.file);
  }

  /**
   * Takes a mod out of the list (its chain closes up). Its file is the caller's to discard first (the main process puts
   * it in the recycle bin). What is installed of it stays recorded: the game keeps it until the next "Install".
   */
  remove(id: string): void {
    this.fileOf(id);
    this.state = { mods: this.state.mods.filter((mod) => mod.id !== id), installed: this.state.installed };
    this.save();
  }

  /**
   * The modatory mod: the first `.bnzmap` of the modatory folder (by name), null when there is none. Throws when it
   * cannot be read or is not risky (a modatory mod changes a game map: it adds the OUT tunnel at its bottom).
   */
  readModatory(): ModatoryMod | null {
    // The profile's hidden folder first (a user's own modatory mod), then the one shipped with the patcher.
    const firstMod = (folder: string | null): string | null => {
      if (folder === null || !existsSync(folder)) {
        return null;
      }
      const name = readdirSync(folder)
        .filter((each) => each.toLowerCase().endsWith(".bnzmap"))
        .sort()[0];
      return name === undefined ? null : join(folder, name);
    };
    const path = firstMod(this.modatoryFolder) ?? firstMod(this.shippedModatoryFolder);
    if (path === null) {
      return null;
    }
    const name = basename(path);
    const bytes = readFileSync(path);
    let read: ReturnType<typeof readBnzmap>;
    try {
      read = readBnzmap(bytes);
    } catch (error: unknown) {
      throw new Error(`The modatory mod "${name}" cannot be read: ${messageOf(error)}`);
    }
    if (!read.patch.risky) {
      throw new Error(`The modatory mod "${name}" is not risky: a modatory mod adds the OUT tunnel at the bottom of a game map.`);
    }
    return { patch: read.patch, sha256: sha256Of(bytes), assets: read.assets, preview: read.preview };
  }

  /**
   * What "Install" applies, in the chains' order (the modatory mod first of its own). A sublayer mod is applied in its
   * place in the list: placed under the floor above it (core/bnzon/placeSublayer.ts), the first under the modatory mod's
   * exit. An exit with no sublayer mod after it is plugged.
   */
  installPlan(modatory: ModatoryMod | null, allowRisky = false): InstallPlan {
    const [unreadable] = this.unreadableMods();
    if (unreadable !== undefined) {
      throw new Error(unreadable);
    }
    const items: InstallItem[] = [];
    // Without the modatory mod (none, or left out in the risky mode), a sublayer mod has no exit to go under.
    if (modatory === null) {
      const sublayer = this.state.mods.map((entry) => this.modOf(entry).patch).find((patch) => patch?.map === SUBLAYER_MAP);
      if (sublayer !== undefined && sublayer !== null) {
        throw new Error(`"${sublayer.name}" is a sublayer mod: it goes under the mandatory mod's exit. Activate the mandatory mod again, or remove the sublayer mods.`);
      }
    }
    if (modatory !== null) {
      const { patch } = modatory;
      items.push({ id: patch.idNamespace, name: patch.name, version: patch.version, sha256: modatory.sha256, patch, assets: modatory.assets });
    }
    const chainOrder = this.chains(modatory).map((chain) => chain.map);
    const entries = [...this.state.mods].sort(
      (a, b) => chainOrder.indexOf(chainMapOf(this.mapOf(a), modatory)) - chainOrder.indexOf(chainMapOf(this.mapOf(b), modatory)),
    );
    for (const entry of entries) {
      const read = readBnzmap(readFileSync(join(this.libraryFolder, entry.file)));
      // A risky mod imported while the risky mode was on is installed only while it still is.
      if (isRiskyPatch(read.patch) && !allowRisky) {
        throw new Error(riskyRefusal(read.patch.name));
      }
      items.push({ id: entry.id, name: read.patch.name, version: read.patch.version, sha256: entry.sha256, patch: read.patch, assets: read.assets });
    }
    // No sublayer mod goes under a No stack mod (a risky mod without a tunnel OUT) of the floors' map.
    let stackEndedBy: string | null = null;
    for (const [index, item] of items.entries()) {
      if (item.patch.kind === "sublayer" && stackEndedBy !== null) {
        throw new Error(noStackRefusal(item.name, stackEndedBy));
      }
      const isModatory = modatory !== null && index === 0;
      if (!isModatory && modatory !== null && isNoStack(item.patch) && item.patch.map === modatory.patch.map) {
        stackEndedBy = item.name;
      }
    }
    return { items };
  }

  /** Records what is installed now (it replaces the record: what is not in `items` is no longer installed). */
  recordInstalled(items: readonly InstallItem[]): void {
    this.state = { mods: this.state.mods, installed: Object.fromEntries(items.map((item) => [item.id, { sha256: item.sha256, version: item.version }])) };
    this.save();
  }

  /** The chains, one per game map, in the order their first mod was imported; the modatory mod first of its own. */
  chains(modatory: ModatoryMod | null): MapChain[] {
    const chains = new Map<string, ModCard[]>();
    if (modatory !== null) {
      chains.set(modatory.patch.map, [cardOf(modatory.patch, modatory.sha256, true, this.installedOf(modatory.patch.idNamespace), modatory.preview)]);
    }
    for (const entry of this.state.mods) {
      const card = this.cardOfEntry(entry);
      // A sublayer mod goes under the last floor of the modatory mod's map: it is of that chain.
      const map = chainMapOf(card.map, modatory);
      const chain = chains.get(map);
      if (chain === undefined) {
        chains.set(map, [card]);
      } else {
        chain.push(card);
      }
    }
    return [...chains].map(([map, mods]) => ({ map, mods }));
  }
}
