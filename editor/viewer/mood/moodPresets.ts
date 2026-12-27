/**
 * The ready-made moods of the World mood block. They were chosen in the game, and are strong on purpose: the user sees
 * at once what each one does, then makes it softer.
 */

import { MOOD_HASHES, type MoodValue, type MoodValues, OWN_MOOD, PICTURE_HASHES } from "../../../core/game/moodSettings.ts";
import { isSameMoodValue } from "./changedSettings.ts";

export type MoodPresetKey =
  | "frozenWinter"
  | "summerNight"
  | "citySunset"
  | "beachSunset"
  | "martianDust"
  | "shadesOfGray"
  | "popArt"
  | "comicBook"
  | "racoonCity"
  | "midnightCinema";

/** A mood of the game: the name of its level, and its name in this level. */
export type GameMood = { readonly environment: string; readonly profile: string };

export interface MoodPreset {
  readonly key: MoodPresetKey;
  /** The settings that it changes, by the hash of their name. */
  readonly settings: MoodValues;
  /** The mood of the game that it changes. */
  readonly mood: GameMood;
}

const DARK_DESERT: GameMood = { environment: "DesertLevel", profile: "DesertLevel01Black" };

const colour = (red: number, green: number, blue: number): MoodValue => [red, green, blue, 1];

/** The four settings of the exposure. */
function exposure(...values: readonly [number, number, number, number]): MoodValues {
  return Object.fromEntries(MOOD_HASHES.exposure.map((hash, index) => [hash, values[index] ?? 0]));
}

const LIGHTER_DESERT = exposure(-1.25, -0.75, -1.15, -1.15);

/** In the order of the screen. */
export const MOOD_PRESETS: readonly MoodPreset[] = [
  { key: "frozenWinter", mood: OWN_MOOD, settings: { [MOOD_HASHES.filterColour]: colour(0.2, 0.3, 1) } },
  {
    key: "summerNight",
    mood: OWN_MOOD,
    settings: {
      [MOOD_HASHES.filterColour]: colour(0.2, 0.25, 0.8),
      [MOOD_HASHES.sunColour]: colour(0.3, 0.4, 1),
      [MOOD_HASHES.ambientColour]: colour(0.1, 0.15, 0.5),
    },
  },
  {
    key: "citySunset",
    mood: OWN_MOOD,
    settings: {
      [MOOD_HASHES.sunColour]: colour(1, 0.2, 0),
      [MOOD_HASHES.ambientColour]: colour(1.5, 0.2, 0),
      [MOOD_HASHES.mistColour]: colour(1, 0.2, 0),
      [MOOD_HASHES.mistDistance]: 120,
    },
  },
  {
    key: "beachSunset",
    mood: OWN_MOOD,
    settings: {
      [MOOD_HASHES.sunColour]: colour(1, 0.5, 0.2),
      [MOOD_HASHES.filterColour]: colour(1, 0.85, 0.7),
      [MOOD_HASHES.mistColour]: colour(1, 0.6, 0.3),
    },
  },
  {
    key: "martianDust",
    mood: OWN_MOOD,
    settings: {
      [MOOD_HASHES.filterColour]: colour(0.75, 0.5, 0.25),
      [MOOD_HASHES.mistColour]: colour(1, 0.85, 0.6),
      [MOOD_HASHES.mistDistance]: 80,
      [MOOD_HASHES.ambientColour]: colour(0.3, 1.5, 0.3),
    },
  },
  { key: "shadesOfGray", mood: OWN_MOOD, settings: { [PICTURE_HASHES.saturation]: [0, 0, 0, 0] } },
  { key: "popArt", mood: OWN_MOOD, settings: { [MOOD_HASHES.flatColours]: colour(0, 0, 1) } },
  {
    // A white sun, and a dark and dense picture without colours.
    key: "comicBook",
    mood: OWN_MOOD,
    settings: {
      [MOOD_HASHES.sunColour]: [2.7, 2.562, 2.7, 1],
      ...exposure(-3.3, -2.8, -3.2, -3.2),
      [MOOD_HASHES.filterColour]: colour(2, 2, 2),
      [MOOD_HASHES.flatColours]: colour(0, 0, 2),
      [PICTURE_HASHES.contrast]: [4.15, 0.83, 0, 0],
      [PICTURE_HASHES.saturation]: [0, 0, 0, 0],
      [PICTURE_HASHES.brightness]: [0.55, 0.55, 0, 0],
    },
  },
  {
    // A low green sun, a green light from below, and a black mist close to DK.
    key: "racoonCity",
    mood: DARK_DESERT,
    settings: {
      [MOOD_HASHES.sunColour]: colour(0.101, 2, 0.101),
      [MOOD_HASHES.sunAngles[1]]: 48,
      [MOOD_HASHES.sunAngles[2]]: -43,
      ...LIGHTER_DESERT,
      [MOOD_HASHES.ambientColour]: [0.468, 1.5, 0.168, 0],
      [MOOD_HASHES.belowColours[0]]: colour(2.627, 4, 0.944),
      [MOOD_HASHES.belowColours[1]]: colour(2.627, 4, 0.944),
      [MOOD_HASHES.mistColour]: [0, 0, 0, 0],
      [MOOD_HASHES.mistDistance]: 67.6,
      [MOOD_HASHES.hazeDistances[0]]: 27.7,
      [MOOD_HASHES.hazeDistances[1]]: 34.625,
      [MOOD_HASHES.filterColour]: colour(0.6, 0.461, 0.22),
      [MOOD_HASHES.flatColours]: colour(0.502, 1, 0.694),
      [PICTURE_HASHES.contrast]: [2.95, 0.59, 0, 0],
      [PICTURE_HASHES.saturation]: [0.6, 0, 0, 0],
    },
  },
  {
    // The blue night of a film.
    key: "midnightCinema",
    mood: DARK_DESERT,
    settings: { ...LIGHTER_DESERT, [MOOD_HASHES.filterColour]: colour(0, 0, 1), [MOOD_HASHES.flatColours]: colour(0, 0, 1) },
  },
];

/**
 * The preset that has exactly this mood and these settings. Null: there is none, for example because the user made one
 * softer.
 */
export function presetOf(settings: MoodValues = {}, mood: GameMood = OWN_MOOD): MoodPresetKey | null {
  const found = MOOD_PRESETS.find(
    (preset) =>
      isSameName(preset.mood.environment, mood.environment) &&
      isSameName(preset.mood.profile, mood.profile) &&
      Object.keys(preset.settings).length === Object.keys(settings).length &&
      Object.entries(preset.settings).every(([hash, value]) => isSameMoodValue(value, settings[hash])),
  );
  return found?.key ?? null;
}

/** The game does not always write its names with the same capital letters. */
function isSameName(first: string, second: string): boolean {
  return first.toLowerCase() === second.toLowerCase();
}
