/**
 * What the page of the patcher and its main program tell each other.
 *
 * This file imports nothing, because the page cannot load the files of the main program.
 */

/** "update": the game has another version of the mod. */
export type ModStatus = "installed" | "update" | "notInstalled";

/** What the card of a mod shows. */
export interface ModCard {
  /** All the versions of a mod have the same id. */
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  /** What is new in this version. */
  readonly releaseNotes: string | null;
  /** The map of the game that DK leaves to enter the mod. */
  readonly map: string;
  /** How many strata the mod adds. They stay together in the list. */
  readonly layerCount: number;
  readonly risky: boolean;
  /** A risky mod without a way out. No other mod can go under it. */
  readonly noStack: boolean;
  /** The mod that comes with the patcher. It is always the first of its map. */
  readonly mandatory: boolean;
  readonly status: ModStatus;
  /** The version that the game has, when it is not the one of the card. */
  readonly installedVersion: string | null;
  /** The picture of the mod, as a `data:` address. */
  readonly preview: string | null;
}

/** The mods that DK enters from one map of the game, in the order where he meets them. */
export interface MapChain {
  readonly map: string;
  readonly mods: readonly ModCard[];
}

export interface PatcherStatus {
  readonly appVersion: string;
  /** The folder of the recomp. Null when it is not known. */
  readonly installFolder: string | null;
  /** Whether this folder has the files of the game. The patcher needs them. */
  readonly gameFilesFound: boolean;
  /** What is wrong with a folder or with a mod. */
  readonly problem: string | null;
  readonly recompVersion: string | null;
  readonly gameVersion: string | null;
  /** Nothing is installed before the user accepts the disclaimer. */
  readonly disclaimerAccepted: boolean;
  /** Without this mode, the only risky mod that can be installed is the mandatory one. */
  readonly riskyMode: boolean;
  /** Whether Install leaves the mandatory mod out. This is only possible in the risky mode. */
  readonly modatoryLeftOut: boolean;
  /** Nothing is installed while the game runs. */
  readonly gameRunning: boolean;
  readonly chains: readonly MapChain[];
}

/** The answer to a request that failed: why it failed, in words for the user. */
export interface PatcherRefusal {
  readonly refused: string;
}

/** What a mod changes. The user reads it before adding the mod. */
export interface ModSummary {
  readonly name: string;
  readonly author: string;
  readonly version: string | null;
  /** How many strata the mod adds. With 0, it only changes the ones of the game. */
  readonly layers: number;
  /** The map of the game that is above the mod. */
  readonly under: string;
  /** The maps of the game that the mod changes. */
  readonly changedMaps: readonly string[];
  /** Whether the mod changes the lists that all the maps of the game share. */
  readonly changesGameData: boolean;
  readonly land: number;
  readonly objects: number;
  readonly bananas: number;
  readonly characters: number;
  readonly madeFor: { readonly game: string; readonly recomp: string };
  /** The versions of this computer. */
  readonly yours: { readonly game: string | null; readonly recomp: string | null };
}

/** A mod that the user chose, and that is not added yet. The page answers with an `ImportChoice`. */
export interface ImportProposal {
  /** "otherAuthor": a mod of the list has the same id, but it was made by someone else. */
  readonly kind: "new" | "update" | "otherAuthor";
  /** The mod of the list with the same id. */
  readonly inList: { readonly author: string; readonly version: string | null } | null;
  readonly summary: ModSummary;
}

/** "add" also replaces the mod of the list with the same id. "copy" keeps both. */
export type ImportChoice = "add" | "copy" | "cancel";

/** What an install did. */
export interface InstallReport {
  readonly status: PatcherStatus;
  /** The names of the mods, in their order. */
  readonly installed: readonly string[];
  /** How many files were written. */
  readonly files: number;
  /** Where the old folder of mods was moved. Null when there was none to keep. */
  readonly setAside: string | null;
  /** Null when the sound could not be read in the game. */
  readonly successSound: SuccessSound | null;
}

/** A sound of the game: one list of samples for each speaker. */
export interface SuccessSound {
  readonly sampleRate: number;
  readonly channels: readonly Int16Array[];
}

/** One step of an install. */
export type InstallStep =
  | {
      readonly kind: "mod";
      readonly name: string;
      readonly index: number;
      readonly count: number;
      /** The piece of ground that is being built. Null when there is none. */
      readonly piece: { readonly done: number; readonly count: number } | null;
    }
  | { readonly kind: "compress"; readonly done: number; readonly count: number }
  | { readonly kind: "write"; readonly count: number };

export interface InstallProgress {
  /** From 0 to 1. */
  readonly fraction: number;
  readonly step: InstallStep;
}

/** A copy of the saves of the game. */
export interface SaveCopyView {
  readonly name: string;
  /** When it was made, as an ISO date. */
  readonly made: string;
  /** What was about to happen. */
  readonly reason: "install" | "testInGame" | "restore";
  /** The first copy was made before any mod, and is never removed. */
  readonly first: boolean;
}

/** What the page can ask the main program. */
export interface PatcherApi {
  status(): Promise<PatcherStatus>;
  /** Asks the user for a mod. The answer is the status when the user gives up. */
  importMod(): Promise<PatcherStatus | PatcherRefusal | { readonly proposal: ImportProposal }>;
  /** Adds the mod that `importMod` proposed, or forgets it. */
  finishImport(choice: ImportChoice): Promise<PatcherStatus | PatcherRefusal>;
  /** Gives the mods of a map a new order. `ids` names all of them, without the mandatory one. */
  reorder(map: string, ids: readonly string[]): Promise<PatcherStatus | PatcherRefusal>;
  /** Takes a mod off the list. Its file goes to the recycle bin. */
  removeMod(id: string): Promise<PatcherStatus | PatcherRefusal>;
  /** Writes the mods of the list in the game. The game must be closed. */
  install(): Promise<InstallReport | PatcherRefusal>;
  acceptDisclaimer(): Promise<PatcherStatus | PatcherRefusal>;
  setRiskyMode(on: boolean): Promise<PatcherStatus | PatcherRefusal>;
  setModatoryLeftOut(leftOut: boolean): Promise<PatcherStatus | PatcherRefusal>;
  /** The copies of the saves. The last one comes first. */
  saveCopies(): Promise<SaveCopyView[] | PatcherRefusal>;
  /** Puts a copy back in the game. The saves of now are copied first. */
  restoreSaves(name: string): Promise<SaveCopyView[] | PatcherRefusal>;
  /** Asks the user for the folder of the recomp. */
  chooseInstallFolder(): Promise<PatcherStatus | PatcherRefusal>;
  /** Opens the page of the project in the browser of the user. */
  openProjectPage(): Promise<void>;
  /** `listener` is called when the window comes back to the front. */
  onRefresh(listener: () => void): void;
  /** `listener` is called at each step of an install. */
  onInstallProgress(listener: (progress: InstallProgress) => void): void;
}
