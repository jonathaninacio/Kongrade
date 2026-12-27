/**
 * Reads and writes the file of the builds. The main program keeps it in the user's own folder, beside the catalogue.
 */

import { isJsonList, isJsonObject, type JsonValue, parseJson } from "../../../../core/formats/json.ts";
import { fieldsOf, textLike, textUpTo } from "../../../../core/formats/jsonReaders.ts";
import { requireJsonObject } from "../../../../core/formats/readJson.ts";
import { isFixedPlacement } from "../../blocks/sublayer/sublayerParts.ts";
import { elementName } from "../../document/elementNames.ts";
import { modelsOf } from "../../document/importedModel.ts";
import type { ModPlacement } from "../../document/modDocument.ts";
import { newSublayer } from "../../document/newMod.ts";
import { readModDocument } from "../../document/read/readModDocument.ts";
import type { AssetPicture } from "../capturedAsset.ts";
import type { Build } from "./build.ts";
import { BUILD_ELEMENTS_MIN } from "./buildOfGroup.ts";

export const BUILDS_VERSION = 1;
export const BUILDS_FILE_NAME = "my-builds.json";

const KEY = /^build:[0-9TZ:.#-]{1,64}$/;
const DATE_MAX = 64;
const PICTURE_FRAMES_MAX = 64;
/** Nothing else than a picture, because the window writes this address in the style of the card. */
const PICTURE_URL = /^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+=*$/;

export function buildsFile(builds: readonly Build[]): string {
  return JSON.stringify({ version: BUILDS_VERSION, builds });
}

/** `unread` counts the builds that cannot be read. A file that is not a file of builds counts as one. */
export interface ReadBuilds {
  readonly builds: readonly Build[];
  readonly unread: number;
}

export function readBuilds(value: JsonValue | undefined): ReadBuilds {
  const listed = isJsonObject(value) && value["version"] === BUILDS_VERSION ? value["builds"] : null;
  if (!isJsonList(listed)) {
    return { builds: [], unread: 1 };
  }
  const builds = new Map<string, Build>();
  let unread = 0;
  for (const json of listed) {
    try {
      const build = readBuild(json);
      builds.set(build.key, builds.get(build.key) ?? build);
    } catch {
      unread += 1;
    }
  }
  return { builds: [...builds.values()], unread };
}

function readBuild(json: JsonValue): Build {
  const { read } = fieldsOf(json, "A build");
  const { placements, switches, models, assets, picture } = requireJsonObject(json, "A build", "an object");
  const name = read("name", readGroupName);
  // A build is read as a mod, so that its elements are checked in the same way.
  const emptyMod = requireJsonObject(parseJson(JSON.stringify(newSublayer())), "An empty mod", "an object");
  const mod = readModDocument({ ...emptyMod, placements, switches, models, assets }, `build ${name}`);
  // The reader adds the blocks that every sublayer has.
  const kept = mod.placements.filter((placement) => !isFixedPlacement(placement));
  requireOneGroup(kept);
  return {
    build: true,
    key: read("key", textLike(KEY, "the key of a build")),
    name,
    placements: kept,
    switches: mod.switches,
    models: modelsOf(mod),
    assets: mod.assets ?? {},
    picture: readPicture(picture),
    addedAt: read("addedAt", textUpTo(DATE_MAX)),
  };
}

function readGroupName(value: JsonValue | undefined, where: string): string {
  if (typeof value !== "string" || elementName(value) !== value) {
    throw new Error(`${where} must be the name of a group.`);
  }
  return value;
}

function requireOneGroup(placements: readonly ModPlacement[]): void {
  const groups = new Set(placements.map(({ group }) => group));
  const ids = new Set(placements.map(({ id }) => id));
  if (ids.size < BUILD_ELEMENTS_MIN || ids.size !== placements.length || groups.size !== 1 || groups.has(undefined)) {
    throw new Error("A build must be one group.");
  }
}

/** Null when it is not a picture that the editor drew. The build is kept all the same. */
function readPicture(value: JsonValue | undefined): AssetPicture | null {
  if (!isJsonObject(value)) {
    return null;
  }
  const { image, frames } = value;
  const isPicture = typeof image === "string" && PICTURE_URL.test(image);
  const hasFrames = typeof frames === "number" && Number.isInteger(frames) && frames >= 1 && frames <= PICTURE_FRAMES_MAX;
  return isPicture && hasFrames ? { image, frames } : null;
}
