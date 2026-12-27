/**
 * The game that the editor reads: its files, its version, and what the page asked for last.
 */

import { app } from "electron";
import { errorMessage } from "../../core/errorMessage.ts";
import { openGameInstallation } from "../../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { TextureCache } from "../textureCache.ts";
import type { ViewerStatus } from "../viewer/api/viewerApi.ts";
import { ViewerSession } from "../viewer/session/ViewerSession.ts";
import { maxSamplesOf } from "../viewer/settings/terrainDetail.ts";
import { readCommandLine } from "./modFiles.ts";
import { currentSettings } from "./settings.ts";

interface OpenGame {
  readonly installFolder: string;
  readonly files: RomfsReader;
  /** Null when the recomp did not record it. */
  readonly version: string | null;
  /** Reads a map and all that the page shows of it. */
  readonly session: ViewerSession;
  /** The textures of the ground, kept on the computer once they are decoded. */
  readonly textures: TextureCache;
}

let game: OpenGame | null = null;
const start = readCommandLine();
let status: ViewerStatus = { installFolder: null, problem: null, stages: [], start };

/** The game that is open. Null when the user has not chosen its folder, or when it cannot be read. */
export function openGame(): OpenGame | null {
  return game;
}

/** The same, for what cannot be done without a game. */
export function requireGame(): OpenGame {
  if (game === null) {
    throw new Error("No game installation is open.");
  }
  return game;
}

/** What the page shows at its start: the folder of the game, its maps, and what is wrong. */
export function viewerStatus(): ViewerStatus {
  return status;
}

/** Says a problem to the page. The game that is open stays open. */
export function tellProblem(problem: string): ViewerStatus {
  status = { ...status, problem };
  return status;
}

/** Opens the game of a folder, in the place of the one that is open. */
export function useInstallFolder(installFolder: string): ViewerStatus {
  game = null;
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    status = { installFolder, problem: installation.problem, stages: [], start };
    return status;
  }
  try {
    const versions = readInstalledVersions(installation.installFolder);
    const files = new RomfsReader(installation);
    const session = new ViewerSession(files, versions);
    session.setMaxSamples(maxSamplesOf(currentSettings().terrainDetail));
    const stages = session.library.stages();
    game = { installFolder, files, version: versions.gameVersion, session, textures: new TextureCache(app.getPath("userData"), versions.gameVersion) };
    status = { installFolder, problem: null, stages, start };
  } catch (error: unknown) {
    status = { installFolder, problem: errorMessage(error), stages: [], start };
  }
  return status;
}
