/**
 * Reads the versions of the recomp and of the game that are installed. The recomp writes them in "dkb-install.json", in
 * the install folder.
 * A patch says which versions it was made for. A newer recomp can read a file in another way, and a newer game can have
 * other maps. So the patcher compares the versions, and warns when they are different.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isJsonObject, type JsonValue, parseJson } from "../formats/json.ts";

const INSTALL_RECORD_FILE_NAME = "dkb-install.json";

/** The recomp gives a code to each version of the game. It only accepts these two. Another code is shown as it is. */
const GAME_VERSION_BY_BUILD_CODE: Readonly<Record<string, string>> = {
  dkb100: "1.0.0",
  dkb458752: "3.2.0",
};

export interface InstalledVersions {
  /** Such as "0.5.1+44ba6b1". Null: the file does not say it. */
  readonly recompVersion: string | null;
  /** Such as "3.2.0". Null: the file does not say it. */
  readonly gameVersion: string | null;
}

/** Reads the versions. Both are null when the file is missing or broken. */
export function readInstalledVersions(installFolder: string): InstalledVersions {
  const recordPath = join(installFolder, INSTALL_RECORD_FILE_NAME);
  if (!existsSync(recordPath)) {
    return { recompVersion: null, gameVersion: null };
  }
  let record: JsonValue;
  try {
    record = parseJson(readFileSync(recordPath, "utf-8"));
  } catch {
    return { recompVersion: null, gameVersion: null };
  }
  if (!isJsonObject(record)) {
    return { recompVersion: null, gameVersion: null };
  }
  const { release, game: buildCode } = record;
  return {
    recompVersion: typeof release === "string" ? release : null,
    gameVersion: typeof buildCode === "string" ? (GAME_VERSION_BY_BUILD_CODE[buildCode] ?? buildCode) : null,
  };
}
