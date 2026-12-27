/**
 * The settings of a mood that the author of a mod can change, such as the colour of the sun or the thickness of the
 * mist.
 *
 * The files of the game do not have the names of these settings. They only have a hash of each name, with 8 hexadecimal
 * digits. What each one does was found by changing it and looking at the game.
 *
 * A setting is a number, or a colour. A colour has four numbers: red, green, blue, and a last one that the game keeps.
 * A number above 1 makes the colour stronger.
 *
 * `moodValues.ts` reads the values that a mood of the game starts with.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import { isJsonList, type JsonValue } from "../formats/json.ts";

export type MoodValue = number | readonly number[];
/** The values of some settings, by the hash of their name. */
export type MoodValues = Readonly<Record<string, MoodValue>>;
/** The values of some settings, by the kind of the file that has them, then by the hash of their name. */
export type MoodSettingsByFile = Readonly<Record<string, Readonly<Record<string, MoodValue | boolean>>>>;

/** The kind of the file that has the light and the mist. */
export const MOOD_SETTINGS_KIND = "bprojgfxbase";

export const MOOD_HASHES = {
  sunColour: "75406ed9",
  sunAngles: ["bd7f8e68", "527902d5", "d12c5991"],
  /** How light the picture is. The four values always change together. */
  exposure: ["709c66b5", "ed0ccf3a", "3e8ffa4a", "0282c513"],
  ambientColour: "68c3b62b",
  /** The light that comes from below. Both have the same colour. */
  belowColours: ["a63e4ec4", "22996291"],
  /** This colour also tints everything that is far away. */
  mistColour: "d2388346",
  mistDistance: "63aadc70",
  /** Where the light haze starts, and where it ends. */
  hazeDistances: ["d6a81521", "babada86"],
  /** A colour over the whole picture, the sky included. White changes nothing. */
  filterColour: "442011f7",
  /** How flat the colours are. White changes nothing. A lower number gives more contrast, and 0 gives flat colours. */
  flatColours: "adf8f6cf",
} as const;

/** The settings that are colours. The others are numbers. */
const MOOD_COLOUR_HASHES: readonly string[] = [
  MOOD_HASHES.sunColour,
  MOOD_HASHES.ambientColour,
  ...MOOD_HASHES.belowColours,
  MOOD_HASHES.mistColour,
  MOOD_HASHES.filterColour,
  MOOD_HASHES.flatColours,
];

/** All the settings of the light and of the mist. */
export const MOOD_SETTING_HASHES: readonly string[] = Object.values(MOOD_HASHES).flat();

/** The kind of the file that has the settings of the picture. */
export const PICTURE_SETTINGS_KIND = "baglccr";

/**
 * The settings of the picture. Each one has four numbers.
 *
 * Every level has its own list of steps for the colours of the picture. These hashes only have this meaning in the list
 * of the level where a mod is played. So a mod always keeps this list, whatever mood it has.
 */
export const PICTURE_HASHES = {
  /** The level has [1, 1, 0, 0]. With 0 the picture is black, and with 4 it is white. */
  brightness: "8e157ff5",
  /** The level has [2.5, 0.5, 0, 0]. With [10, 2] the picture is dark and dense. */
  contrast: "601b1ed9",
  /** The level has [1.1, 0, 0, 0]. With 0 the picture is grey. */
  saturation: "171c2e4f",
} as const;

export const PICTURE_SETTING_HASHES: readonly string[] = Object.values(PICTURE_HASHES);

/** The mood of the level where a mod is played. A mod has it when its author chooses no other. */
export const OWN_MOOD = { environment: "RaceLevel", profile: "Default" } as const;

/** True when a value that comes from outside is right for a setting. */
export function isMoodValue(hash: string, value: JsonValue | undefined): value is MoodValue {
  if (MOOD_COLOUR_HASHES.includes(hash) || PICTURE_SETTING_HASHES.includes(hash)) {
    return isJsonList(value) && value.length === 4 && value.every(isFiniteNumber);
  }
  return MOOD_SETTING_HASHES.includes(hash) && isFiniteNumber(value);
}

function isFiniteNumber(value: JsonValue | undefined): boolean {
  return typeof value === "number" && Number.isFinite(value);
}

/** The moods of a level. */
export interface EnvironmentMoods {
  /** Such as "IceLevel". */
  readonly environment: string;
  /** Such as "Default" and "IceLevel03". */
  readonly profiles: readonly string[];
}
