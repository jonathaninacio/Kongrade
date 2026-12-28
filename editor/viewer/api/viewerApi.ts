/**
 * Everything that the window can ask of the main program. The page cannot read a file or the game by itself.
 *
 * `editor/preload.cts` gives these functions to the page, and `editor/main/requests.ts` checks that each one is
 * answered.
 */

import type { TransformEdit } from "../../../core/bnzon/transformEdit.ts";
import type { AiApp, AiAppsView } from "../aiLink/aiAppTypes.ts";
import type { AiLinkAnswer, AiLinkCommand } from "../aiLink/aiLinkTypes.ts";
import type { AssetCatalogue } from "../catalogue/assetCatalogue.ts";
import type { Build } from "../catalogue/builds/build.ts";
import type { MyModels } from "../catalogue/models/myModels.ts";
import type { MyModelsFile } from "../catalogue/models/readMyModels.ts";
import type { InterfaceSettings, SettingsView } from "../settings/appSettings.ts";
import type { ClearablePart, StorageView } from "../settings/storageTypes.ts";
import type { ExportApi } from "./exportApi.ts";
import type { GameApi } from "./gameApi.ts";
import type { ModDetails, PatchSummary, SessionFile } from "./modFileTypes.ts";

export interface ViewerStatus {
  /** The folder where the recomp is installed. Null: it is not known yet. */
  readonly installFolder: string | null;
  /** Why the game cannot be read. Null: it can. */
  readonly problem: string | null;
  /** The names of all the maps of the game. */
  readonly stages: readonly string[];
  /** What the command that started the editor asks to open. */
  readonly start: { readonly stage: string | null; readonly scenario: number | null; readonly patch: PatchSummary | null };
}

/** The settings, the space on the disk, and the AI apps. */
interface SettingsApi {
  settings(): Promise<SettingsView>;
  changeSettings(change: Partial<InterfaceSettings>): Promise<SettingsView>;
  /** Asks the user where the recomp is installed. */
  chooseInstallFolder(): Promise<ViewerStatus>;
  /** The space that Kongrade takes on the disk. */
  storage(): Promise<StorageView>;
  clearStorage(part: ClearablePart): Promise<StorageView>;
  aiApps(): Promise<AiAppsView>;
  linkAiApp(app: AiApp, link: boolean): Promise<AiAppsView>;
  /** Copies the settings that another AI app needs. */
  copyAiSettings(): Promise<void>;
  /** Opens the page of the project in the browser of the user. */
  openProjectPage(): Promise<void>;
}

/** The files of the user. A function that asks for a file gives null when the user chooses none. */
interface FileApi {
  choosePatch(): Promise<PatchSummary | null>;
  /** Writes the details of an open mod in its file, and the places of the elements that the user moved. */
  saveMod(path: string, details: ModDetails, moves: readonly TransformEdit[]): Promise<PatchSummary>;
  /** Writes the session in its file. The user chooses this file the first time, and each time with `saveAs`. */
  saveSession(text: string, saveAs: boolean): Promise<SessionFile | null>;
  /** Writes the session in its file, without any question. Null: it has no file yet. */
  autosaveSession(text: string): Promise<SessionFile | null>;
  openSession(): Promise<SessionFile | null>;
  /** Forgets the file of the session, for a new mod. */
  forgetSession(): Promise<void>;
  /** The answer is false when the user chooses no file. */
  exportTexts(text: string, name: string): Promise<boolean>;
  importTexts(): Promise<string | null>;
}

/** The catalogue, the builds and the 3D models of the user. A save of the first two gives back what was kept. */
interface CatalogueApi {
  catalogue(): Promise<AssetCatalogue>;
  saveCatalogue(catalogue: AssetCatalogue): Promise<AssetCatalogue>;
  builds(): Promise<readonly Build[]>;
  saveBuilds(builds: readonly Build[]): Promise<readonly Build[]>;
  myModels(): Promise<MyModels>;
  saveMyModels(models: MyModelsFile): Promise<void>;
}

/** The AI that works in the window. */
interface AiApi {
  onAiCommand(listener: (command: AiLinkCommand) => void): void;
  aiAnswer(answer: AiLinkAnswer): Promise<void>;
}

export interface ViewerApi extends GameApi, SettingsApi, FileApi, CatalogueApi, ExportApi, AiApi {
  status(): Promise<ViewerStatus>;
}
