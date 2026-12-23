/** The values a level's profile starts with for a mood's settings (`moodSettings.ts`), read from the user's game. */

import { readAamp, type AampDocument, type AampList, type AampParameter } from "../formats/aamp.ts";
import { environmentProfileFiles } from "../formats/environmentProfiles.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { MOOD_SETTINGS_KIND, MOOD_SETTING_HASHES, OWN_MOOD, PICTURE_SETTINGS_KIND, PICTURE_SETTING_HASHES, type MoodValue } from "./moodSettings.ts";

function parameterValue(parameter: AampParameter): MoodValue | undefined {
  if (typeof parameter.value === "string") {
    return undefined;
  }
  const view = new DataView(parameter.value.buffer, parameter.value.byteOffset, parameter.value.byteLength);
  if (parameter.type === 1 && parameter.value.byteLength >= 4) {
    return view.getFloat32(0, true);
  }
  // A colour (6) or four numbers (5, the colour grading's values).
  if ((parameter.type === 5 || parameter.type === 6) && parameter.value.byteLength >= 16) {
    return [0, 1, 2, 3].map((index) => view.getFloat32(index * 4, true));
  }
  return undefined;
}

function collect(list: AampList, wanted: ReadonlySet<number>, found: Record<string, MoodValue>): void {
  for (const object of list.objects) {
    for (const parameter of object.parameters) {
      if (wanted.has(parameter.hash)) {
        const value = parameterValue(parameter);
        if (value !== undefined) {
          found[(parameter.hash >>> 0).toString(16).padStart(8, "0")] = value;
        }
      }
    }
  }
  for (const child of list.lists) {
    collect(child, wanted, found);
  }
}

/** The values of `hashes` in a file of a profile. */
function valuesOf(document: AampDocument, hashes: readonly string[]): Record<string, MoodValue> {
  const found: Record<string, MoodValue> = {};
  const wanted = new Set(hashes.flatMap((hash) => [Number.parseInt(hash, 16), Number.parseInt(hash, 16) | 0]));
  collect(document.root, wanted, found);
  return found;
}

/** The settings' values in a ".bprojgfxbase" file. */
export function moodValuesOf(document: AampDocument): Record<string, MoodValue> {
  return valuesOf(document, MOOD_SETTING_HASHES);
}

/** The picture's settings in a colour grading file (".baglccr"). */
export function pictureValuesOf(document: AampDocument): Record<string, MoodValue> {
  return valuesOf(document, PICTURE_SETTING_HASHES);
}

/** A profile's file of a kind, read from the game. */
function profileFile(game: GameFileSource, environment: string, profile: string, kind: string): AampDocument {
  const path = `Env/${environment}.Nin_Ounce_NVN2.genvb.zs`;
  const files = readSarc(game.readFile(path)).files;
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
 * The values a level's profile starts with ("IceLevel", "IceLevel03"), read from the game; the picture's settings are
 * the level's own grading's (`OWN_MOOD`), which the sublayer keeps whatever mood it borrows.
 */
export function readMoodValues(game: GameFileSource, environment: string, profile: string): Record<string, MoodValue> {
  return {
    ...moodValuesOf(profileFile(game, environment, profile, MOOD_SETTINGS_KIND)),
    ...pictureValuesOf(profileFile(game, OWN_MOOD.environment, OWN_MOOD.profile, PICTURE_SETTINGS_KIND)),
  };
}
