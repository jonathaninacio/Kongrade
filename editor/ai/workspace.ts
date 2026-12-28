/**
 * What the editor has when its window is not open: the user's settings, the game, and the catalogue. All of it is read
 * from the same files as the window reads.
 */

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { appDataFolder, EDITOR_FOLDER_NAME, localSettingsPath } from "../../core/app/settingsPlace.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { isJsonObject, type JsonObject, parseJson } from "../../core/formats/json.ts";
import { openGameInstallation } from "../../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { CATALOGUE_FILE_NAME, CatalogueFiles } from "../catalogueFiles.ts";
import { type AssetCatalogue, EMPTY_CATALOGUE } from "../viewer/catalogue/assetCatalogue.ts";
import type { Build } from "../viewer/catalogue/builds/build.ts";
import type { CatalogueAsset } from "../viewer/catalogue/capturedAsset.ts";
import type { ImportedModel } from "../viewer/document/importedModel.ts";
import type { AppVersions } from "../viewer/export/exportTypes.ts";
import { readAppSettings } from "../viewer/settings/readAppSettings.ts";

export interface Workspace extends OpenedGame {
  /** The user's Parameters. */
  readonly riskyMode: boolean;
  readonly historySteps: number;
  readonly installFolder: string | null;
  readonly catalogue: AssetCatalogue;
  readonly builds: readonly Build[];
  /** The user's 3D models that are voxels. */
  readonly models: readonly ImportedModel[];
  /** The characters of the game that the window kept. Empty when it kept none. */
  readonly gameNpcs: readonly CatalogueAsset[];
  /** The folder of the mandatory mod that Kongrade Patcher ships. */
  readonly modatoryFolder: string;
}

interface OpenedGame {
  /** Null when no install folder is chosen, or when the game cannot be read. */
  readonly game: RomfsReader | null;
  readonly versions: AppVersions;
  /** Why the game cannot be read. */
  readonly gameProblem: string | null;
}

const NO_VERSIONS: AppVersions = { recompVersion: null, gameVersion: null };
const NO_CATALOGUE = { catalogue: EMPTY_CATALOGUE, builds: [], models: [], gameNpcs: [] } as const;

export function userWorkspace(projectRoot: string, environment: NodeJS.ProcessEnv = process.env): Workspace {
  const stored = readSettingsFile(localSettingsPath(projectRoot, environment));
  const { riskyMode, historySteps } = readAppSettings(stored);
  const folder = stored["recompInstallFolder"];
  const installFolder = typeof folder === "string" ? folder : null;
  const opened = openGame(installFolder);
  const cataloguePath = cataloguePathOf(environment);
  return {
    ...opened,
    ...(cataloguePath === null ? NO_CATALOGUE : readCatalogueFiles(new CatalogueFiles(cataloguePath), opened.versions.gameVersion)),
    riskyMode,
    historySteps,
    installFolder,
    modatoryFolder: join(projectRoot, "patcher", "modatory"),
  };
}

function readSettingsFile(path: string): JsonObject {
  const settings = existsSync(path) ? parseJson(readFileSync(path, "utf-8")) : {};
  return isJsonObject(settings) ? settings : {};
}

function openGame(installFolder: string | null): OpenedGame {
  if (installFolder === null) {
    return { game: null, versions: NO_VERSIONS, gameProblem: null };
  }
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    return { game: null, versions: NO_VERSIONS, gameProblem: installation.problem };
  }
  try {
    return { game: new RomfsReader(installation), versions: readInstalledVersions(installation.installFolder), gameProblem: null };
  } catch (error: unknown) {
    return { game: null, versions: NO_VERSIONS, gameProblem: errorMessage(error) };
  }
}

/**
 * A developer can name another catalogue, for the tests. Null when this computer has no folder for the settings of
 * apps.
 */
function cataloguePathOf(environment: NodeJS.ProcessEnv): string | null {
  const chosen = environment["BNZ_VIEWER_CATALOGUE_FILE"] ?? "";
  if (chosen !== "") {
    return resolve(chosen);
  }
  const appData = appDataFolder(environment);
  return appData === null ? null : join(appData, EDITOR_FOLDER_NAME, CATALOGUE_FILE_NAME);
}

function readCatalogueFiles(files: CatalogueFiles, gameVersion: string | null): Pick<Workspace, "catalogue" | "builds" | "models" | "gameNpcs"> {
  return { catalogue: files.readCatalogue(), builds: files.readBuilds(), models: files.readMyModels().models, gameNpcs: files.readGameNpcs(gameVersion) };
}
