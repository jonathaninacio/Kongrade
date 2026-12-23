/**
 * What Kongrade Patcher's window and its main process tell each other (patcher/main.ts, patcher/preload.cts,
 * patcher/renderer/patcher.ts). No import: the window's code (no Node) and the main process both read it.
 */

/** Where a mod stands against the game: installed as it is, installed in another version, or not installed. */
export type ModStatus = "installed" | "update" | "notInstalled";

/** A mod as its card shows it. */
export interface ModCard {
  /** The mod's own name space (`idNamespace`): one mod, whatever its version. */
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  /** What changed in its version (its patch's "releaseNotes"): shown while it is an update; null: not said. */
  readonly releaseNotes: string | null;
  /** The game map whose entry tube its strata start from. */
  readonly map: string;
  /** How many strata it makes: a card of several strata moves as one block. */
  readonly layerCount: number;
  readonly risky: boolean;
  /** "No stack": a risky mod without a tunnel OUT; no sublayer mod goes under it (core/bnzon/placeSublayer.ts `isNoStack`). */
  readonly noStack: boolean;
  /** The modatory mod: first of its chain, never moved. */
  readonly mandatory: boolean;
  readonly status: ModStatus;
  /** The version installed, when another one than the card's ("update"). */
  readonly installedVersion: string | null;
  /** Its preview ("preview.png" of its .bnzmap) as a data: address, or null: the card shows a placeholder. */
  readonly preview: string | null;
}

/** The mods that start from one game map, in the chain's order (the modatory mod first). */
export interface MapChain {
  readonly map: string;
  readonly mods: readonly ModCard[];
}

export interface PatcherStatus {
  readonly appVersion: string;
  /** The recomp's install folder; null when none is found or chosen. */
  readonly installFolder: string | null;
  /** True when that folder holds the game's files (romfs): Kongrade Patcher cannot work without them. */
  readonly gameFilesFound: boolean;
  /** What is wrong with the install folder, or with the modatory folder; null when nothing. */
  readonly problem: string | null;
  readonly recompVersion: string | null;
  readonly gameVersion: string | null;
  /** True once the disclaimer was accepted (Parameters, Disclaimer): nothing is installed before. */
  readonly disclaimerAccepted: boolean;
  /** The risky mode (Parameters, About): risky mods, other than the modatory one, can be imported and installed. */
  readonly riskyMode: boolean;
  /** In the risky mode only: the modatory mod is left out of the install (its card stays, greyed). */
  readonly modatoryLeftOut: boolean;
  /** True while the game runs: nothing is installed then. */
  readonly gameRunning: boolean;
  readonly chains: readonly MapChain[];
}

/** A request that failed: its message, for the window to show. */
export interface PatcherRefusal {
  readonly refused: string;
}

/** What a mod changes, shown before it is added (patcher/modSummary.ts). */
export interface ModSummary {
  readonly name: string;
  readonly author: string;
  readonly version: string | null;
  /** The new layers it adds; 0: none, it only changes the game's own. */
  readonly layers: number;
  /** The game map whose chain it goes in. */
  readonly under: string;
  /** The game's own maps it changes; empty: none. */
  readonly changedMaps: readonly string[];
  /** It changes the game's data lists (they are not of one map). */
  readonly changesGameData: boolean;
  readonly land: number;
  readonly objects: number;
  readonly bananas: number;
  readonly characters: number;
  readonly madeFor: { readonly game: string; readonly recomp: string };
  /** The versions installed here; null: not known. */
  readonly yours: { readonly game: string | null; readonly recomp: string | null };
}

/**
 * A mod chosen by "Import mod", read but not added yet: the window shows what it changes, then answers with an
 * `ImportChoice`. "new": it is not in the list; "update": it takes the place of the one in the list (`inList`);
 * "otherAuthor": it says it is that one too, but its author is not the same.
 */
export interface ImportProposal {
  readonly kind: "new" | "update" | "otherAuthor";
  readonly inList: { readonly author: string; readonly version: string | null } | null;
  readonly summary: ModSummary;
}

/** "add": added, or put in the place of the one in the list. "copy": added below the other author's. */
export type ImportChoice = "add" | "copy" | "cancel";

/** What an installation did: the mods installed (in order), the files, the folder set aside. */
export interface InstallReport {
  readonly status: PatcherStatus;
  readonly installed: readonly string[];
  readonly files: number;
  readonly setAside: string | null;
  /** The sound played for a successful install, read from the user's game (null: it could not be read). */
  readonly successSound: SuccessSound | null;
}

/** A sound of the game, ready to play: its sample rate and its samples (16 bits), one list per channel. */
export interface SuccessSound {
  readonly sampleRate: number;
  readonly channels: readonly Int16Array[];
}

/** The requests the window may make (`window.patcher`). */
/**
 * How far an install has gone (shown by the window's progress bar): a fraction (0 to 1) and what is being done, a mod
 * applied (its name, position, how many, and the voxel piece it builds: the ones done and how many, or null before its
 * first one or when it has none), the files compressed, or the "mods" folder written.
 */
export interface InstallProgress {
  readonly fraction: number;
  readonly step:
    | {
        readonly kind: "mod";
        readonly name: string;
        readonly index: number;
        readonly count: number;
        readonly piece: { readonly done: number; readonly count: number } | null;
      }
    | { readonly kind: "compress"; readonly done: number; readonly count: number }
    | { readonly kind: "write"; readonly count: number };
}

/** A copy of the game's saves (patcher/saveCopies.ts), as Parameters' Saves lists it. */
export interface SaveCopyView {
  readonly name: string;
  /** When it was made (ISO). */
  readonly made: string;
  /** Before what: an install, a test in game (Kongrade Editor), or a restore. */
  readonly reason: "install" | "testInGame" | "restore";
  /** The very first copy, before any mod: never removed. */
  readonly first: boolean;
}

export interface PatcherApi {
  status(): Promise<PatcherStatus>;
  /** Opens the dialog to choose a `.bnzmap`: what it is, for `finishImport` (or the status, when the dialog is cancelled). */
  importMod(): Promise<PatcherStatus | PatcherRefusal | { readonly proposal: ImportProposal }>;
  /** The user's answer to the proposal: the mod is added, or forgotten. */
  finishImport(choice: ImportChoice): Promise<PatcherStatus | PatcherRefusal>;
  /** The new order of a map's chain: the ids of its movable mods, all of them. */
  reorder(map: string, ids: readonly string[]): Promise<PatcherStatus | PatcherRefusal>;
  /** Takes an imported mod off the list, its copy in the patcher's folder put in the recycle bin. */
  removeMod(id: string): Promise<PatcherStatus | PatcherRefusal>;
  /** Applies the mods of the list to the game and writes them into the recomp's "mods" folder (the game closed). */
  install(): Promise<InstallReport | PatcherRefusal>;
  /** "I have read and I accept" (Parameters, Disclaimer): installing is allowed from then on, kept in the settings. */
  acceptDisclaimer(): Promise<PatcherStatus | PatcherRefusal>;
  /** Turns the risky mode on or off (the window asks "Are you sure?" before turning it on). */
  setRiskyMode(on: boolean): Promise<PatcherStatus | PatcherRefusal>;
  /** Leaves the modatory mod out of the install, or puts it back (the risky mode only). */
  setModatoryLeftOut(leftOut: boolean): Promise<PatcherStatus | PatcherRefusal>;
  /** The copies of the game's saves, the latest first (none: no install folder yet). */
  saveCopies(): Promise<SaveCopyView[] | PatcherRefusal>;
  /** Puts a copy back as the game's saves (the game closed; the saves as they are copied first); the copies after. */
  restoreSaves(name: string): Promise<SaveCopyView[] | PatcherRefusal>;
  /** Opens the dialog to choose the recomp's install folder. */
  chooseInstallFolder(): Promise<PatcherStatus | PatcherRefusal>;
  /** Opens the project's page (core/about/about.ts, `PROJECT_PAGE`) in the user's browser. */
  openProjectPage(): Promise<void>;
  /** Called when the window comes back to the front: the game may have been opened or closed meanwhile. */
  onRefresh(listener: () => void): void;
  /** Called while an install runs, at each of its steps. */
  onInstallProgress(listener: (progress: InstallProgress) => void): void;
}
