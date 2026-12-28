/**
 * Answers the requests of the catalogue: its assets, the user's own builds and 3D models, and the characters read from
 * the game.
 *
 * All of it is kept in the user's own folder, never in the project, because the pictures are drawn from the game's
 * models.
 */

import { join } from "node:path";
import { app } from "electron";
import { CATALOGUE_FILE_NAME, CatalogueFiles } from "../catalogueFiles.ts";
import { openGame } from "./openGame.ts";
import { developerSetting } from "./program.ts";
import { onRequest } from "./requests.ts";

export function answerCatalogueRequests(): void {
  const files = new CatalogueFiles(developerSetting("BNZ_VIEWER_CATALOGUE_FILE") ?? join(app.getPath("userData"), CATALOGUE_FILE_NAME));

  onRequest("catalogue", () => files.readCatalogue());
  onRequest("saveCatalogue", (_request, catalogue) => files.writeCatalogue(catalogue));

  onRequest("builds", () => files.readBuilds());
  onRequest("saveBuilds", (_request, builds = []) => files.writeBuilds(builds));

  onRequest("myModels", () => files.readMyModels());
  onRequest("saveMyModels", (_request, models) => files.writeMyModels(models));

  onRequest("keptGameNpcs", () => [...files.readGameNpcs(gameVersion())]);
  onRequest("keepGameNpcs", (_request, assets) => files.writeGameNpcs(assets, gameVersion()));
}

function gameVersion(): string | null {
  return openGame()?.version ?? null;
}
