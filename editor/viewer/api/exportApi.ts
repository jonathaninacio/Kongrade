/**
 * What the window asks for the Export page. In the requests, `patchText` is the patch of the mod of the session, and
 * `assets` has its files, by their path in "assets/".
 */

import type { ExportCheck, InGameTestState, TestInstallProgress, TestInstallResult } from "../checks/exportCheckTypes.ts";

type ExportAssets = ReadonlyMap<string, Uint8Array>;

export interface ExportApi {
  /** The preview, as a PNG picture. Null: there is none. */
  exportPreview(): Promise<Uint8Array | null>;
  /** Asks the user for a picture. Null: the user chose none. */
  exportReadPicture(): Promise<{ png: Uint8Array; width: number; height: number } | null>;
  exportSetPreview(png: Uint8Array): Promise<void>;
  exportRemovePreview(): Promise<void>;
  /** Writes a .bnzmap where the user chooses. The answer is the name of the file, or null when the user chose none. */
  exportBnzmap(patchText: string, assets: ExportAssets): Promise<string | null>;
  /** Looks for problems. The errors come first. */
  exportChecks(patchText: string, assets: ExportAssets): Promise<ExportCheck[]>;
  /** Installs the mod as Kongrade Patcher does, and writes nothing in the game. */
  exportTestInstall(patchText: string, assets: ExportAssets): Promise<TestInstallResult>;
  onTestInstallProgress(listener: (progress: TestInstallProgress) => void): void;
  /**
   * Installs only this mod in the game, then starts the game. The mods of the user are set aside until the game ends.
   */
  exportTestInGame(patchText: string, assets: ExportAssets): Promise<void>;
  inGameTestState(): Promise<InGameTestState>;
  onInGameTest(listener: (state: InGameTestState) => void): void;
  /** Puts the mods of the user back now. */
  inGameTestRestore(): Promise<void>;
}
