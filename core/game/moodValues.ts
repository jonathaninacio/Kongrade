/**
 * Reads the settings of the moods of the game, such as the colour of the light or the thickness of the mist. The editor
 * shows them as the first values of a mood of the mod.
 */

import { type AampDocument, type AampList, type AampParameter, hashText, PARAMETER_TYPE } from "../formats/aamp/aampTypes.ts";
import { floatsOf } from "../formats/aamp/aampValues.ts";
import { readAamp } from "../formats/aamp/readAamp.ts";
import { environmentProfileFiles } from "../formats/environmentProfiles.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { MOOD_SETTING_HASHES, MOOD_SETTINGS_KIND, type MoodValue, OWN_MOOD, PICTURE_SETTING_HASHES, PICTURE_SETTINGS_KIND } from "./moodSettings.ts";

/** The values of some settings, by the hash of their name. */
type MoodValues = Record<string, MoodValue>;

/**
 * The settings that a mood can change are numbers and colours. The colour settings of the picture have four numbers.
 */
const SETTING_TYPES: ReadonlySet<number> = new Set([PARAMETER_TYPE.float, PARAMETER_TYPE.fourFloats, PARAMETER_TYPE.colour]);

function valueOf(parameter: AampParameter): MoodValue | undefined {
  const floats = SETTING_TYPES.has(parameter.type) ? floatsOf(parameter) : undefined;
  return parameter.type === PARAMETER_TYPE.float ? floats?.[0] : floats;
}

function parametersOf(list: AampList): AampParameter[] {
  return [...list.objects.flatMap((object) => object.parameters), ...list.lists.flatMap(parametersOf)];
}

function valuesOf(document: AampDocument, hashes: readonly string[]): MoodValues {
  const values: MoodValues = {};
  for (const parameter of parametersOf(document.root)) {
    const hash = hashText(parameter.hash);
    const value = hashes.includes(hash) ? valueOf(parameter) : undefined;
    if (value !== undefined) {
      values[hash] = value;
    }
  }
  return values;
}

/** The settings of the light and of the mist, in a file ".bprojgfxbase". */
function moodValuesOf(document: AampDocument): MoodValues {
  return valuesOf(document, MOOD_SETTING_HASHES);
}

/** The colour settings of the picture, in a file ".baglccr". */
function pictureValuesOf(document: AampDocument): MoodValues {
  return valuesOf(document, PICTURE_SETTING_HASHES);
}

/** The file of a mood that has a kind of settings. */
function profileFile(game: GameFileSource, environment: string, profile: string, kind: string): AampDocument {
  const path = `Env/${environment}.Nin_Ounce_NVN2.genvb.zs`;
  const { files } = readSarc(game.readFile(path));
  const list = files.get(`${environment.toLowerCase()}.bgenv`);
  if (list === undefined) {
    throw new Error(`${path} has no profile list.`);
  }
  const file = environmentProfileFiles(readAamp(list), profile)?.get(kind);
  const data = file === undefined ? undefined : files.get(file);
  if (data === undefined) {
    throw new Error(`"${profile}" of ${path} has no ".${kind}" file.`);
  }
  return readAamp(data);
}

/**
 * The settings of a mood of the game, such as "IceLevel03" of "IceLevel". The colour settings of the picture are the
 * ones of the level of the mod, because a mod keeps them with any mood.
 */
export function readMoodValues(game: GameFileSource, environment: string, profile: string): MoodValues {
  return {
    ...moodValuesOf(profileFile(game, environment, profile, MOOD_SETTINGS_KIND)),
    ...pictureValuesOf(profileFile(game, OWN_MOOD.environment, OWN_MOOD.profile, PICTURE_SETTINGS_KIND)),
  };
}
