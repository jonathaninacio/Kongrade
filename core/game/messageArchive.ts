/**
 * Finds the archive that has the texts of the game in a language.
 */

import type { GameLanguage } from "../bnzon/gameLanguages.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

/** The versions of the archives, newest first. The game reads the newest. */
const VERSIONS = ["300", "200", "100"];

/** Undefined: the game does not have this language. */
export function messageArchivePath(source: GameFileSource, language: GameLanguage): string | undefined {
  return VERSIONS.map((version) => `Mals/${language}.Product.${version}.sarc.zs`).find((path) => source.has(path));
}
