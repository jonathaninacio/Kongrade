/**
 * The version of the project after a pull request is merged: one step more, such as 0.1.3 after 0.1.2. A pull request
 * can also choose the version itself, such as 0.2.0. packaging/raiseVersion.ts uses this file.
 */

import { type JsonObject, parseJson } from "../core/formats/json.ts";
import { requireJsonObject } from "../core/formats/readJson.ts";

const THREE_NUMBERS = /^(\d+)\.(\d+)\.(\d+)$/;

/** The version that a package.json says: three numbers. */
export function versionOf(packageText: string): string {
  const { version } = requireJsonObject(parseJson(packageText), "package.json", "an object");
  if (typeof version !== "string" || !THREE_NUMBERS.test(version)) {
    throw new Error(`The version of package.json must be three numbers, such as 0.1.2: ${JSON.stringify(version)}.`);
  }
  return version;
}

/**
 * The version to write after a merge, or null to leave it as it is. `before` and `after` are the versions just before
 * and just after the merge. `now` is the latest version of the main branch: another pull request can be merged in
 * between.
 */
export function versionToWrite(before: string, after: string, now: string): string | null {
  return before === after ? now.replace(THREE_NUMBERS, (_, major, minor, patch) => `${major}.${minor}.${Number(patch) + 1}`) : null;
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
