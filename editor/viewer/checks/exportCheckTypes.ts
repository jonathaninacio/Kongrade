/**
 * What the checks and the tests of an export find.
 *
 * This file only holds types, because the page and the main program both read it.
 */

/** A problem found before the export. An error keeps the mod from being exported, a warning does not. */
export type ExportCheck =
  /** Several operations use the same seed, so they would give the same id to different objects. */
  | { readonly kind: "repeatedSeed"; readonly level: "error"; readonly seed: string; readonly count: number }
  /** Other blocks erase this one entirely. */
  | { readonly kind: "erasedBlock"; readonly level: "warning"; readonly id: string; readonly label: string }
  /** This block is so small that it contains the centre of none of its cells. */
  | {
      readonly kind: "tooSmallBlock";
      readonly level: "warning";
      readonly id: string;
      readonly label: string;
      /** In metres. */
      readonly cellSize: number;
      /** A ball of this width, in metres, always contains a cell. */
      readonly safeSize: number;
      /** Whether no smaller cells exist. */
      readonly smallestCells: boolean;
    }
  /** The mod no longer has some of the elements that this script waits for, or acts on. */
  | { readonly kind: "goneTargets"; readonly level: "warning"; readonly id: string; readonly label: string; readonly events: number; readonly actions: number }
  /** This file of the package is a file of the game. */
  | { readonly kind: "gameFile"; readonly level: "warning"; readonly file: string; readonly gamePath: string }
  | { readonly kind: "bigPackage"; readonly level: "warning"; readonly bytes: number }
  /** The mod was made with another version of the game than the installed one. */
  | { readonly kind: "otherGameVersion"; readonly level: "warning"; readonly made: string; readonly installed: string };

/** What "Test install" found. It installs the mod as Kongrade Patcher does, and writes nothing in the game. */
export type TestInstallResult =
  | {
      readonly ok: true;
      readonly seconds: number;
      /** How many files of the game the mod changes. */
      readonly files: number;
      readonly warnings: readonly string[];
    }
  | { readonly ok: false; readonly seconds: number; readonly error: string };

/** Where "Test in game" is. While the user plays, their own mods are set aside. "restored" says that they are back. */
export type InGameTestState =
  | { readonly kind: "idle" }
  | { readonly kind: "installing" }
  | { readonly kind: "playing" }
  | { readonly kind: "restored" }
  | { readonly kind: "failed"; readonly error: string };

export interface TestInstallProgress {
  /** From 0 to 1. */
  readonly fraction: number;
  /** The mod that is being installed. Empty while the files are compressed. */
  readonly mod: string;
}
