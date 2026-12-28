/**
 * The version of the project after a pull request is merged. The title of the pull request starts with its kind, which
 * says the number that goes up. After 0.2.7:
 * - "[epic] …" gives 0.3.0;
 * - "[theme] SnowFox" gives 1.0.0, and this version has a name;
 * - every other title gives 0.2.8.
 * A pull request can also choose the version itself. packaging/raiseVersion.ts uses this file.
 */

import { type JsonObject, parseJson } from "../core/formats/json.ts";
import { requireJsonObject } from "../core/formats/readJson.ts";

const THREE_NUMBERS = /^(\d+)\.(\d+)\.(\d+)$/;
/** The kind of a pull request, at the start of its title: "[epic] new map format". */
const KIND = /^\[(\w+)\]/;
/** GitHub adds the number of the pull request at the end of the title: "[theme] SnowFox (#12)". */
const PULL_REQUEST_NUMBER = /\(#\d+\)$/;

/** The version that a package.json says: three numbers. */
export function versionOf(packageText: string): string {
  const { version } = requireJsonObject(parseJson(packageText), "package.json", "an object");
  if (typeof version !== "string" || !THREE_NUMBERS.test(version)) {
    throw new Error(`The version of package.json must be three numbers, such as 0.1.2: ${JSON.stringify(version)}.`);
  }
  return version;
}

/** The versions around a merge. */
export interface MergeVersions {
  /** Just before the merge. */
  before: string;
  /** Just after the merge. It is another one when the pull request chose its version. */
  after: string;
  /** The latest one of the main branch: another pull request can be merged in between. */
  now: string;
}

/** The version to write after a merge, or null to leave it as it is. `title` is the one of the pull request. */
export function versionToWrite({ before, after, now }: MergeVersions, title: string): string | null {
  return before === after ? raisedVersion(now, kindOf(title)) : null;
}

/** The name of a theme: "SnowFox" for the title "[theme] SnowFox (#12)". The other kinds have none, so it is empty. */
export function themeName(title: string): string {
  return kindOf(title) === "theme" ? title.replace(KIND, "").replace(PULL_REQUEST_NUMBER, "").trim() : "";
}

function kindOf(title: string): string | undefined {
  return KIND.exec(title)?.[1]?.toLowerCase();
}

/** One number goes up, and the ones after it start again from 0. */
function raisedVersion(version: string, kind: string | undefined): string {
  return version.replace(THREE_NUMBERS, (_, major: string, minor: string, patch: string) => {
    switch (kind) {
      case "theme":
        return `${Number(major) + 1}.0.0`;
      case "epic":
        return `${major}.${Number(minor) + 1}.0`;
      default:
        return `${major}.${minor}.${Number(patch) + 1}`;
    }
  });
}

/** The text of package.json or of its lock file, with another version. The lock file says the version twice. */
export function withVersion(fileText: string, version: string): string {
  const file = requireJsonObject(parseJson(fileText), "The file", "an object");
  const changed: JsonObject = { ...file, version };
  return `${JSON.stringify(file["packages"] === undefined ? changed : { ...changed, packages: packagesWithVersion(file, version) }, null, 2)}\n`;
}

/** The packages of a lock file. The project itself is the one without a name. */
function packagesWithVersion({ packages }: JsonObject, version: string): JsonObject {
  const all = requireJsonObject(packages, "packages", "an object");
  return { ...all, "": { ...requireJsonObject(all[""], 'packages[""]', "an object"), version } };
}
