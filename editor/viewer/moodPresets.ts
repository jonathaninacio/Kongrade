/**
 * The World mood's mood presets: recipes tried in game on the Rhinodrome's own mood without its glow.
 * Exaggerated on purpose, so
 * that the lever each one pushes is plain to see and can be toned down.
 */

import { MOOD_HASHES, OWN_MOOD, PICTURE_HASHES, type MoodValues } from "../../core/game/moodSettings.ts";

export type MoodPresetKey = "frozenWinter" | "summerNight" | "citySunset" | "beachSunset" | "martianDust" | "shadesOfGray" | "popArt" | "comicBook" | "racoonCity" | "midnightCinema";

export interface MoodPreset {
  readonly key: MoodPresetKey;
  /** The settings it changes from its mood's (by hash, as a mood keeps them). */
  readonly settings: MoodValues;
  /** The mood it is made on; absent: the level's own (`OWN_MOOD`). */
  readonly mood?: { readonly environment: string; readonly profile: string };
}

/** The mood a preset is made on. */
export function presetMood(preset: MoodPreset): { readonly environment: string; readonly profile: string } {
  return preset.mood ?? OWN_MOOD;
}

const colour = (red: number, green: number, blue: number): readonly number[] => [red, green, blue, 1];

/** The presets, in the order shown. */
export const MOOD_PRESETS: readonly MoodPreset[] = [
  { key: "frozenWinter", settings: { [MOOD_HASHES.filterColour]: colour(0.2, 0.3, 1) } },
  {
    key: "summerNight",
    settings: {
      [MOOD_HASHES.filterColour]: colour(0.2, 0.25, 0.8),
      [MOOD_HASHES.sunColour]: colour(0.3, 0.4, 1),
      [MOOD_HASHES.ambientColour]: colour(0.1, 0.15, 0.5),
    },
  },
  {
    key: "citySunset",
    settings: {
      [MOOD_HASHES.sunColour]: colour(1, 0.2, 0),
      [MOOD_HASHES.ambientColour]: colour(1.5, 0.2, 0),
      [MOOD_HASHES.mistColour]: colour(1, 0.2, 0),
      [MOOD_HASHES.mistDistance]: 120,
    },
  },
  {
    key: "beachSunset",
    settings: {
      [MOOD_HASHES.sunColour]: colour(1, 0.5, 0.2),
      [MOOD_HASHES.filterColour]: colour(1, 0.85, 0.7),
      [MOOD_HASHES.mistColour]: colour(1, 0.6, 0.3),
    },
  },
  {
    key: "martianDust",
    settings: {
      [MOOD_HASHES.filterColour]: colour(0.75, 0.5, 0.25),
      [MOOD_HASHES.mistColour]: colour(1, 0.85, 0.6),
      [MOOD_HASHES.mistDistance]: 80,
      [MOOD_HASHES.ambientColour]: colour(0.3, 1.5, 0.3),
    },
  },
  { key: "shadesOfGray", settings: { [PICTURE_HASHES.saturation]: [0, 0, 0, 0] } },
  { key: "popArt", settings: { [MOOD_HASHES.flatColours]: colour(0, 0, 1) } },
  // Pop Art in greys, made by the user in the editor (test.bnzmap, 2026-12-10): a white sun, the picture darker
  // (exposure -3.2 or so), dense and without colour.
  {
    key: "comicBook",
    settings: {
      [MOOD_HASHES.sunColour]: [2.7, 2.562, 2.7, 1],
      [MOOD_HASHES.exposure[0]]: -3.3,
      [MOOD_HASHES.exposure[1]]: -2.8,
      [MOOD_HASHES.exposure[2]]: -3.2,
      [MOOD_HASHES.exposure[3]]: -3.2,
      [MOOD_HASHES.filterColour]: colour(2, 2, 2),
      [MOOD_HASHES.flatColours]: colour(0, 0, 2),
      [PICTURE_HASHES.contrast]: [4.15, 0.83, 0, 0],
      [PICTURE_HASHES.saturation]: [0, 0, 0, 0],
      [PICTURE_HASHES.brightness]: [0.55, 0.55, 0, 0],
    },
  },
  // Made in the editor on the Rhinodrome's mood: a green sun low in the sky, a sickly green light from below, a black
  // mist close by, paler. Then moved to the black desert's mood, with its lightened exposure (seen in game).
  {
    key: "racoonCity",
    mood: { environment: "DesertLevel", profile: "DesertLevel01Black" },
    settings: {
      [MOOD_HASHES.sunColour]: colour(0.101, 2, 0.101),
      [MOOD_HASHES.sunAngles[1]]: 48,
      [MOOD_HASHES.sunAngles[2]]: -43,
      [MOOD_HASHES.exposure[0]]: -1.25,
      [MOOD_HASHES.exposure[1]]: -0.75,
      [MOOD_HASHES.exposure[2]]: -1.15,
      [MOOD_HASHES.exposure[3]]: -1.15,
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
  // A night as in the cinema (seen in game): the black desert's mood, lightened, with the picture's filter and its flat colours in pure blue.
  {
    key: "midnightCinema",
    mood: { environment: "DesertLevel", profile: "DesertLevel01Black" },
    settings: {
      [MOOD_HASHES.exposure[0]]: -1.25,
      [MOOD_HASHES.exposure[1]]: -0.75,
      [MOOD_HASHES.exposure[2]]: -1.15,
      [MOOD_HASHES.exposure[3]]: -1.15,
      [MOOD_HASHES.filterColour]: colour(0, 0, 1),
      [MOOD_HASHES.flatColours]: colour(0, 0, 1),
    },
  },
];

function same(a: MoodValues[string] | undefined, b: MoodValues[string] | undefined): boolean {
  if (typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) < 1e-3;
  }
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => Math.abs(value - (b[index] ?? Number.NaN)) < 1e-3);
}

/**
 * The preset a mood is exactly (its mood, absent: the level's own; its settings as chosen, not toned down), or null.
 */
export function presetOf(settings: MoodValues | undefined, mood: { readonly environment: string; readonly profile: string } = OWN_MOOD): MoodPresetKey | null {
  const shown = settings ?? {};
  const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  const found = MOOD_PRESETS.find(
    (preset) =>
      sameName(presetMood(preset).environment, mood.environment) &&
      sameName(presetMood(preset).profile, mood.profile) &&
      Object.keys(preset.settings).length === Object.keys(shown).length &&
      Object.entries(preset.settings).every(([hash, value]) => same(value, shown[hash])),
  );
  return found?.key ?? null;
}
