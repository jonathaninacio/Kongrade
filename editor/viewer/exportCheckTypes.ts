/** What a check before export finds (editor/viewer/exportChecks.ts): plain types, for the window too. */
export type ExportCheck =
  | { readonly kind: "repeatedSeed"; readonly level: "error"; readonly seed: string; readonly count: number }
  | { readonly kind: "erasedBlock"; readonly level: "warning"; readonly id: string; readonly label: string }
  /**
   * `cellSize`: its cells (metres); `safeSize`: how wide a ball always holds a cell (metres); `smallestCells`: no piece
   * has smaller cells.
   */
  | {
      readonly kind: "tooSmallBlock";
      readonly level: "warning";
      readonly id: string;
      readonly label: string;
      readonly cellSize: number;
      readonly safeSize: number;
      readonly smallestCells: boolean;
    }
  /** A script (its id and name) that waits for, or acts on, this many elements that are no longer in the mod (editor/viewer/scriptChecks.ts). */
  | { readonly kind: "goneTargets"; readonly level: "warning"; readonly id: string; readonly label: string; readonly events: number; readonly actions: number }
  | { readonly kind: "gameFile"; readonly level: "warning"; readonly file: string; readonly gamePath: string }
  | { readonly kind: "bigPackage"; readonly level: "warning"; readonly bytes: number }
  | { readonly kind: "otherGameVersion"; readonly level: "warning"; readonly made: string; readonly installed: string };

/**
 * A test install (Export's "Test install", editor/installTestWorker.ts): the mod installed with Kongrade Patcher's own
 * code, after the mandatory mod, nothing written to the game. Its warnings and how many game files it changes, or
 * the error that would stop the patcher.
 */
export type TestInstallResult =
  | { readonly ok: true; readonly seconds: number; readonly files: number; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly seconds: number; readonly error: string };

/**
 * Export's test in game (patcher/inGameTest.ts): installing (as a test install), the game open with the mod (the
 * user's "mods" folder set aside), or over: the folder put back, or what went wrong.
 */
export type InGameTestState =
  | { readonly kind: "idle" }
  | { readonly kind: "installing" }
  | { readonly kind: "playing" }
  | { readonly kind: "restored" }
  | { readonly kind: "failed"; readonly error: string };

/** How far a test install has gone (0 to 1), and the mod being applied ("" while it compresses). */
export interface TestInstallProgress {
  readonly fraction: number;
  readonly mod: string;
}
