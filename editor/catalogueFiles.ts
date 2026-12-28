/**
 * The files of the catalogue, in the user's own folder: the captured assets, the user's builds and 3D models, and the
 * characters read from the game. The editor's window writes them. The AI's tools also read them when no window is open.
 */

import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeWholeFile } from "../core/app/writeWholeFile.ts";
import { type JsonValue, parseJson } from "../core/formats/json.ts";
import { requireJsonObject } from "../core/formats/readJson.ts";
import { type AssetCatalogue, CATALOGUE_VERSION, EMPTY_CATALOGUE } from "./viewer/catalogue/assetCatalogue.ts";
import type { Build } from "./viewer/catalogue/builds/build.ts";
import { BUILDS_FILE_NAME, BUILDS_VERSION, buildsFile, readBuilds, type ReadBuilds } from "./viewer/catalogue/builds/readBuilds.ts";
import type { CatalogueAsset } from "./viewer/catalogue/capturedAsset.ts";
import { type MyModels, NO_MODELS } from "./viewer/catalogue/models/myModels.ts";
import { MODELS_FILE_NAME, myModelsFile, readMyModels, type ReadMyModels } from "./viewer/catalogue/models/readMyModels.ts";
import { readCatalogue } from "./viewer/catalogue/readCatalogue.ts";
import { GAME_NPCS_VERSION } from "./viewer/characters/gameNpcList.ts";

export const CATALOGUE_FILE_NAME = "asset-catalogue.json";
const GAME_NPCS_FILE_NAME = "game-npcs.json";

export class CatalogueFiles {
  readonly #cataloguePath: string;
  /** The file of the models is one that this version wrote. */
  #areModelsWritten = false;

  /** The other files are beside the catalogue. */
  constructor(cataloguePath: string) {
    this.#cataloguePath = cataloguePath;
  }

  // ---------- The captured assets ----------

  /** The catalogue is empty when there is no file, or when the file cannot be read. */
  readCatalogue(): AssetCatalogue {
    try {
      return existsSync(this.#cataloguePath) ? readCatalogue(parseJson(readFileSync(this.#cataloguePath, "utf-8"))) : EMPTY_CATALOGUE;
    } catch {
      return EMPTY_CATALOGUE;
    }
  }

  /** Writes what can be read of the given catalogue, and gives it back. */
  writeCatalogue(given: JsonValue | undefined): AssetCatalogue {
    const checked = readCatalogue(given);
    writeWholeFile(this.#cataloguePath, JSON.stringify(checked));
    return checked;
  }

  // ---------- The user's builds ----------

  /** The builds that can be read. */
  readBuilds(): readonly Build[] {
    return this.#readBuildsFile().builds;
  }

  /**
   * Writes what can be read of the given builds, and gives it back. A file that holds builds which this version cannot
   * read is copied beside first ("….unread"), so that they are not lost.
   */
  writeBuilds(given: JsonValue): readonly Build[] {
    const { builds } = readBuilds({ version: BUILDS_VERSION, builds: given });
    const path = this.#beside(BUILDS_FILE_NAME);
    if (this.#readBuildsFile().unread > 0) {
      copyFileSync(path, `${path}.unread`);
    }
    writeWholeFile(path, buildsFile(builds));
    return builds;
  }

  /** A file that is not JSON counts as one build that cannot be read. */
  #readBuildsFile(): ReadBuilds {
    const path = this.#beside(BUILDS_FILE_NAME);
    if (!existsSync(path)) {
      return { builds: [], unread: 0 };
    }
    try {
      return readBuilds(parseJson(readFileSync(path, "utf-8")));
    } catch {
      return { builds: [], unread: 1 };
    }
  }

  // ---------- The user's 3D models ----------

  /** The models that can be read. */
  readMyModels(): MyModels {
    return this.#readModelsFile().mine;
  }

  /**
   * Writes the given models. When one of them cannot be read, nothing is written, so no model is lost. Without any
   * model, there is no file.
   *
   * A file that holds models which this version cannot read is copied beside first ("….unread"). The file can be heavy,
   * so this is only looked at before the first change.
   */
  writeMyModels(given: JsonValue | undefined): void {
    const { mine, unread } = readMyModels(given);
    if (unread > 0) {
      throw new Error("A 3D model could not be saved in the catalogue.");
    }
    const path = this.#beside(MODELS_FILE_NAME);
    if (!this.#areModelsWritten && this.#readModelsFile().unread > 0) {
      copyFileSync(path, `${path}.unread`);
    }
    this.#areModelsWritten = true;
    if (mine.models.length === 0 && mine.drafts.length === 0) {
      rmSync(path, { force: true });
    } else {
      writeWholeFile(path, JSON.stringify(myModelsFile(mine)));
    }
  }

  #readModelsFile(): ReadMyModels {
    const path = this.#beside(MODELS_FILE_NAME);
    if (!existsSync(path)) {
      return { mine: NO_MODELS, unread: 0 };
    }
    try {
      return readMyModels(parseJson(readFileSync(path, "utf-8")));
    } catch {
      return { mine: NO_MODELS, unread: 1 };
    }
  }

  // ---------- The characters of the game ----------

  /** The characters kept for this version of the game. None are kept for another version. */
  readGameNpcs(gameVersion: string | null): readonly CatalogueAsset[] {
    try {
      const kept = requireJsonObject(parseJson(readFileSync(this.#beside(GAME_NPCS_FILE_NAME), "utf-8")), "The characters", "an object");
      const upToDate = kept["version"] === GAME_NPCS_VERSION && kept["gameVersion"] === gameVersion;
      return upToDate ? readCatalogue(kept["catalogue"]).assets : [];
    } catch {
      return [];
    }
  }

  writeGameNpcs(assets: JsonValue | undefined, gameVersion: string | null): void {
    const catalogue = readCatalogue({ version: CATALOGUE_VERSION, categories: [], assets });
    writeWholeFile(this.#beside(GAME_NPCS_FILE_NAME), JSON.stringify({ version: GAME_NPCS_VERSION, gameVersion, catalogue }));
  }

  #beside(fileName: string): string {
    return join(dirname(this.#cataloguePath), fileName);
  }
}
