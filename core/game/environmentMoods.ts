/**
 * Lists the moods of the game that a mod can use, level by level.
 *
 * Some moods are left out: the ones of the films and of the result screens, and the ones of the files that are not a
 * level. The level of the mods is left out too, because its mood is the one that a mod has when it chooses none.
 */

import { readAamp } from "../formats/aamp/readAamp.ts";
import { environmentProfileNames } from "../formats/environmentProfiles.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { EnvironmentMoods } from "./moodSettings.ts";

const ENVIRONMENT_FILE = /^Env\/([A-Za-z0-9_]+)\.Nin_Ounce_NVN2\.genvb\.zs$/;
const NOT_A_LEVEL = /(Map|Develop)$|^(Default|Layout|ProductCommon.*|RaceLevel)$/;
const NOT_A_PLACE = /^(Demo|LevelStart$|EmerushResult)/;

export function readEnvironmentMoods(game: GameFileSource & { listPaths(): string[] }): EnvironmentMoods[] {
  const environments = game.listPaths().flatMap((path) => ENVIRONMENT_FILE.exec(path)?.[1] ?? []);
  return environments
    .filter((environment) => !NOT_A_LEVEL.test(environment))
    .map((environment) => ({ environment, profiles: readProfiles(game, environment) }))
    .filter(({ profiles }) => profiles.length > 0)
    .sort((a, b) => a.environment.localeCompare(b.environment));
}

/** The moods of a level that show a place. A level whose file cannot be read has none. */
function readProfiles(game: GameFileSource, environment: string): string[] {
  try {
    const list = readSarc(game.readFile(`Env/${environment}.Nin_Ounce_NVN2.genvb.zs`)).files.get(`${environment.toLowerCase()}.bgenv`);
    return list === undefined ? [] : environmentProfileNames(readAamp(list)).filter((name) => !NOT_A_PLACE.test(name));
  } catch {
    return [];
  }
}
