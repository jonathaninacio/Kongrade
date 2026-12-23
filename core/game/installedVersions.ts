/**
 * Reads which recomp and which game version are installed, from the recomp's own record "dkb-install.json" in the
 * install folder.
 *
 * A patch says which recomp and game versions it was made for. A newer recomp may read files differently, and a new
 * game update may change the maps, so the patcher compares these versions and warns when they differ.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const INSTALL_RECORD_FILE_NAME = "dkb-install.json";

/**
 * The recomp names the game builds by an internal code. Only these two builds exist for the PC recomp; an unknown code
 * is shown as it is.
 */
const GAME_VERSION_BY_BUILD_CODE: Readonly<Record<string, string>> = {
  dkb100: "1.0.0",
  dkb458752: "3.2.0",
};

export interface InstalledVersions {
  /** For example "0.5.1+44ba6b1"; null when the record does not say. */
  readonly recompVersion: string | null;
  /** For example "3.2.0"; null when the record does not say. */
  readonly gameVersion: string | null;
}

/** Reads the versions; when the record is missing or broken, both versions are null (the caller warns). */
export function readInstalledVersions(installFolder: string): InstalledVersions {
  const recordPath = join(installFolder, INSTALL_RECORD_FILE_NAME);
  if (!existsSync(recordPath)) {
    return { recompVersion: null, gameVersion: null };
  }
  let record: unknown;
  try {
    record = JSON.parse(readFileSync(recordPath, "utf-8"));
  } catch {
    return { recompVersion: null, gameVersion: null };
  }
  if (typeof record !== "object" || record === null) {
    return { recompVersion: null, gameVersion: null };
  }
  const release: unknown = "release" in record ? record.release : null;
  const buildCode: unknown = "game" in record ? record.game : null;
  return {
    recompVersion: typeof release === "string" ? release : null,
    gameVersion: typeof buildCode === "string" ? (GAME_VERSION_BY_BUILD_CODE[buildCode] ?? buildCode) : null,
  };
}
