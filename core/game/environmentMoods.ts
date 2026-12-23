/**
 * The moods a sublayer may borrow (its World mood block's "Mood"): the environment profiles of the game's levels,
 * read from the user's game. Each level has an environment
 * file "Env/<Level>.Nin_Ounce_NVN2.genvb.zs" whose list "<level>.bgenv" names its profiles. Left out: the cut scenes'
 * profiles ("Demo…"), the presentation shots ("LevelStart"), the results screens ("EmerushResult…"), and the files that
 * are not a level's (maps, development, menus), and the Rhinodrome's own (its sublayers' level: its mood is the one
 * a sublayer has without a Mood).
 */

import { readAamp } from "../formats/aamp.ts";
import { environmentProfileNames } from "../formats/environmentProfiles.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

/** One level's moods: its environment's name ("IceLevel") and its profiles ("Default", "IceLevel03"…). */
export interface EnvironmentMoods {
  readonly environment: string;
  readonly profiles: readonly string[];
}

const ENVIRONMENT_FILE = /^Env\/([A-Za-z0-9_]+)\.Nin_Ounce_NVN2\.genvb\.zs$/;
/** The environment files that are not a level's. */
const NOT_A_LEVEL = /(Map|Develop)$|^(Default|Layout|ProductCommon.*|RaceLevel)$/;
/** The profiles that are not a place's mood. */
const NOT_A_PLACE = /^(Demo|LevelStart$|EmerushResult)/;

/** The levels' moods, by environment name; a file that cannot be read is left out. */
export function readEnvironmentMoods(game: GameFileSource & { listPaths(): string[] }): EnvironmentMoods[] {
  const moods: EnvironmentMoods[] = [];
  for (const path of game.listPaths()) {
    const environment = ENVIRONMENT_FILE.exec(path)?.[1];
    if (environment === undefined || NOT_A_LEVEL.test(environment)) {
      continue;
    }
    try {
      const list = readSarc(game.readFile(path)).files.get(`${environment.toLowerCase()}.bgenv`);
      const profiles = list === undefined ? [] : environmentProfileNames(readAamp(list)).filter((name) => !NOT_A_PLACE.test(name));
      if (profiles.length > 0) {
        moods.push({ environment, profiles });
      }
    } catch {
      // Not readable: not offered.
    }
  }
  return moods.sort((a, b) => a.environment.localeCompare(b.environment));
}
